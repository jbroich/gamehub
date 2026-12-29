package dev.gamehub.registry.image;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.image.RegistryProperties.ImageRegistry;
import dev.gamehub.registry.image.RegistryProperties.RegistryLogin;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient.Redirect;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Asks image registries about images, through the API of the OCI Distribution Specification. It only uses the login of
 * the hub for images that are not public, so that all others do not depend on it. See ADR 033.
 */
@Component
public class ImageRegistryClient {

    private static final Logger log = LoggerFactory.getLogger(ImageRegistryClient.class);

    private static final String[] MANIFEST_TYPES = {
        "application/vnd.oci.image.index.v1+json",
        "application/vnd.docker.distribution.manifest.list.v2+json",
        "application/vnd.oci.image.manifest.v1+json",
        "application/vnd.docker.distribution.manifest.v2+json"
    };

    /** The largest manifest that registries have to accept. */
    private static final int MAX_ANSWER_BYTES = 4 * 1024 * 1024;

    private final RegistryProperties properties;
    private final JsonMapper jsonMapper;
    private final RestClient restClient;

    ImageRegistryClient(RegistryProperties properties, JsonMapper jsonMapper) {
        this.properties = properties;
        this.jsonMapper = jsonMapper;
        // Redirects are followed by hand, because neither the token nor the login must reach the target.
        var requestFactory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(properties.timeout())
                .followRedirects(Redirect.NEVER)
                .build());
        requestFactory.setReadTimeout(properties.timeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    private record Answer(HttpStatus status, HttpHeaders headers, byte[] body) {}

    private static class RegistryUnavailableException extends RuntimeException {

        RegistryUnavailableException(String message) {
            super(message);
        }
    }

    /**
     * Finds out which image is behind the tag right now. Returns nothing if there is no such image, or if the hub may not
     * read it.
     *
     * @param reference in an allowed registry
     * @throws ProblemException if the image registry does not answer
     */
    public Optional<ResolvedImage> resolveImage(ImageReference reference) {
        try {
            var imageRegistry = properties
                    .findImageRegistry(reference.registryName())
                    .orElseThrow(() -> new IllegalArgumentException("Registry is not allowed"));
            return resolveImage(imageRegistry, reference, Optional.empty())
                    .or(() -> properties
                            .findLogin(imageRegistry)
                            .flatMap(login -> resolveImage(imageRegistry, reference, Optional.of(login))));
        } catch (RegistryUnavailableException exception) {
            log.warn("Image registry {}: {}", reference.registryName(), exception.getMessage());
            throw new ProblemException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "IMAGE_REGISTRY_UNAVAILABLE",
                    "The image registry " + reference.registryName() + " does not answer. Try again later");
        }
    }

    private Optional<ResolvedImage> resolveImage(
            ImageRegistry imageRegistry, ImageReference reference, Optional<RegistryLogin> login) {
        var token = fetchToken(imageRegistry, reference, login);
        if (token.isEmpty()) return Optional.empty();
        var answer = fetchManifest(HttpMethod.GET, imageRegistry, reference, reference.tag(), token.get());
        if (isMissing(answer)) return Optional.empty();
        var platforms = findPlatforms(imageRegistry, reference, parseJson(answer), token.get());
        return Optional.of(new ResolvedImage(calculateDigest(answer.body()), platforms, login.isPresent()));
    }

    /**
     * Whether the hub can still use exactly this image. It must not if the registry is no longer allowed.
     *
     * @param isPrivate whether instances load it with the login of the hub. If not, it has to be public.
     */
    public ImageAvailability checkAvailability(ImageReference reference, String digest, boolean isPrivate) {
        var allowedRegistry = properties.findImageRegistry(reference.registryName());
        if (allowedRegistry.isEmpty()) return ImageAvailability.MISSING;
        var imageRegistry = allowedRegistry.get();
        try {
            var isAvailable = isAvailable(imageRegistry, reference, digest, Optional.empty());
            if (!isAvailable && isPrivate) {
                var login = properties.findLogin(imageRegistry);
                isAvailable = login.isPresent() && isAvailable(imageRegistry, reference, digest, login);
            }
            return isAvailable ? ImageAvailability.AVAILABLE : ImageAvailability.MISSING;
        } catch (RegistryUnavailableException exception) {
            log.warn("Image registry {}: {}", reference.registryName(), exception.getMessage());
            return ImageAvailability.UNKNOWN;
        }
    }

    private boolean isAvailable(
            ImageRegistry imageRegistry, ImageReference reference, String digest, Optional<RegistryLogin> login) {
        var token = fetchToken(imageRegistry, reference, login);
        return token.isPresent()
                && !isMissing(fetchManifest(HttpMethod.HEAD, imageRegistry, reference, digest, token.get()));
    }

    /**
     * Even public images need a token in most registries. Returns an empty text if this one needs none, and nothing if
     * it does not give access to the image.
     */
    private Optional<String> fetchToken(
            ImageRegistry imageRegistry, ImageReference reference, Optional<RegistryLogin> login) {
        if (imageRegistry.tokenUrl() == null) return Optional.of("");
        var scope = "&scope=repository:" + getRepositoryPath(reference) + ":pull";
        var answer = requestToken(URI.create(imageRegistry.tokenUrl() + scope), login);
        if (isMissing(answer)) {
            if (login.isPresent()) requireValidLogin(imageRegistry, login.get());
            return Optional.empty();
        }
        var token = parseJson(answer);
        return Optional.of(
                token.path("token").asString(token.path("access_token").asString("")));
    }

    /**
     * Registries give the same answer for an image that the hub may not read and for a login that has expired. Only the
     * first one is the fault of the developer. Without an image in the request, the answer is only about the login.
     */
    private void requireValidLogin(ImageRegistry imageRegistry, RegistryLogin login) {
        if (isMissing(requestToken(imageRegistry.tokenUrl(), Optional.of(login)))) {
            throw new RegistryUnavailableException("refuses the login of the hub");
        }
    }

    private Answer requestToken(URI address, Optional<RegistryLogin> login) {
        return send(
                HttpMethod.GET,
                address,
                headers -> login.ifPresent(
                        registryLogin -> headers.setBasicAuth(registryLogin.username(), registryLogin.password())));
    }

    private Answer fetchManifest(
            HttpMethod method,
            ImageRegistry imageRegistry,
            ImageReference reference,
            String tagOrDigest,
            String token) {
        return send(method, createAddress(imageRegistry, reference, "manifests", tagOrDigest), token);
    }

    private static URI createAddress(
            ImageRegistry imageRegistry, ImageReference reference, String kind, String identifier) {
        return URI.create(
                imageRegistry.apiUrl() + "/v2/" + getRepositoryPath(reference) + "/" + kind + "/" + identifier);
    }

    /** Docker Hub keeps its official images in a namespace that users leave out. */
    private static String getRepositoryPath(ImageReference reference) {
        var isOfficialImage = reference.registryName().equals("docker.io")
                && !reference.repository().contains("/");
        return isOfficialImage ? "library/" + reference.repository() : reference.repository();
    }

    private Set<String> findPlatforms(
            ImageRegistry imageRegistry, ImageReference reference, JsonNode manifest, String token) {
        if (manifest.has("manifests")) {
            return manifest.path("manifests")
                    .valueStream()
                    .map(entry -> describePlatform(entry.path("platform")))
                    .collect(Collectors.toUnmodifiableSet());
        }
        // An image for a single platform names it in its configuration only.
        var configurationDigest = manifest.path("config").path("digest").asString("");
        if (!configurationDigest.matches("sha256:[0-9a-f]{64}")) return Set.of();
        var answer = send(HttpMethod.GET, createAddress(imageRegistry, reference, "blobs", configurationDigest), token);
        var redirectTarget = answer.headers().getLocation();
        if (answer.status().is3xxRedirection() && redirectTarget != null) {
            answer = send(HttpMethod.GET, redirectTarget, "");
        }
        return Set.of(describePlatform(parseJson(answer)));
    }

    private static String describePlatform(JsonNode platform) {
        return platform.path("os").asString("") + "/"
                + platform.path("architecture").asString("");
    }

    /** Registries do not say whether an image is private or does not exist. */
    private static boolean isMissing(Answer answer) {
        return switch (answer.status()) {
            case NOT_FOUND, UNAUTHORIZED, FORBIDDEN -> true;
            default -> false;
        };
    }

    private Answer send(HttpMethod method, URI address, String token) {
        return send(method, address, headers -> {
            if (!token.isEmpty()) headers.setBearerAuth(token);
        });
    }

    private Answer send(HttpMethod method, URI address, Consumer<HttpHeaders> authentication) {
        Answer answer;
        try {
            answer = restClient
                    .method(method)
                    .uri(address)
                    .header(HttpHeaders.ACCEPT, MANIFEST_TYPES)
                    .headers(authentication)
                    .exchange((request, response) -> new Answer(
                            HttpStatus.valueOf(response.getStatusCode().value()),
                            response.getHeaders(),
                            response.getBody().readNBytes(MAX_ANSWER_BYTES)));
        } catch (ResourceAccessException | UncheckedIOException | IllegalArgumentException exception) {
            throw new RegistryUnavailableException(exception.getMessage());
        }
        var isUsable = answer.status().is2xxSuccessful() || answer.status().is3xxRedirection() || isMissing(answer);
        if (!isUsable) throw new RegistryUnavailableException("status " + answer.status());
        return answer;
    }

    private JsonNode parseJson(Answer answer) {
        try {
            return jsonMapper.readTree(answer.body());
        } catch (JacksonException exception) {
            throw new RegistryUnavailableException("answer is not JSON");
        }
    }

    /** Calculated here instead of trusting the header, because the approval relies on it. */
    private static String calculateDigest(byte[] manifest) {
        try {
            return "sha256:"
                    + HexFormat.of()
                            .formatHex(MessageDigest.getInstance("SHA-256").digest(manifest));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
