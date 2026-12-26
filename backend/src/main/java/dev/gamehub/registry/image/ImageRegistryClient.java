package dev.gamehub.registry.image;

import dev.gamehub.platform.ProblemException;
import dev.gamehub.registry.image.RegistryProperties.ImageRegistry;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient.Redirect;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Optional;
import java.util.Set;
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

/** Asks image registries about public images, through the API of the OCI Distribution Specification. */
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
        // Redirects are followed by hand, because the token must not reach the target.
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
     * Finds out which image is behind the tag right now. Returns nothing if there is no such public image.
     *
     * @param reference in an allowed registry
     * @throws ProblemException if the image registry does not answer
     */
    public Optional<ResolvedImage> resolveImage(ImageReference reference) {
        try {
            var imageRegistry = properties
                    .findImageRegistry(reference.registryName())
                    .orElseThrow(() -> new IllegalArgumentException("Registry is not allowed"));
            var token = fetchToken(imageRegistry, reference);
            if (token.isEmpty()) return Optional.empty();
            var answer = fetchManifest(HttpMethod.GET, imageRegistry, reference, reference.tag(), token.get());
            if (isMissing(answer)) return Optional.empty();
            var platforms = findPlatforms(imageRegistry, reference, parseJson(answer), token.get());
            return Optional.of(new ResolvedImage(calculateDigest(answer.body()), platforms));
        } catch (RegistryUnavailableException exception) {
            log.warn("Image registry {}: {}", reference.registryName(), exception.getMessage());
            throw new ProblemException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "IMAGE_REGISTRY_UNAVAILABLE",
                    "The image registry " + reference.registryName() + " does not answer. Try again later");
        }
    }

    /** Whether the hub can still use exactly this image. It must not if the registry is no longer allowed. */
    public ImageAvailability checkAvailability(ImageReference reference, String digest) {
        var allowedRegistry = properties.findImageRegistry(reference.registryName());
        if (allowedRegistry.isEmpty()) return ImageAvailability.MISSING;
        try {
            var imageRegistry = allowedRegistry.get();
            var token = fetchToken(imageRegistry, reference);
            if (token.isEmpty()) return ImageAvailability.MISSING;
            var answer = fetchManifest(HttpMethod.HEAD, imageRegistry, reference, digest, token.get());
            return isMissing(answer) ? ImageAvailability.MISSING : ImageAvailability.AVAILABLE;
        } catch (RegistryUnavailableException exception) {
            log.warn("Image registry {}: {}", reference.registryName(), exception.getMessage());
            return ImageAvailability.UNKNOWN;
        }
    }

    /**
     * Even public images need a token in most registries. Returns an empty text if this one needs none, and nothing if
     * the image is not public.
     */
    private Optional<String> fetchToken(ImageRegistry imageRegistry, ImageReference reference) {
        if (imageRegistry.tokenUrl() == null) return Optional.of("");
        var scope = "&scope=repository:" + getRepositoryPath(reference) + ":pull";
        var answer = send(HttpMethod.GET, URI.create(imageRegistry.tokenUrl() + scope), "");
        if (isMissing(answer)) return Optional.empty();
        var token = parseJson(answer);
        return Optional.of(
                token.path("token").asString(token.path("access_token").asString("")));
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
        Answer answer;
        try {
            answer = restClient
                    .method(method)
                    .uri(address)
                    .header(HttpHeaders.ACCEPT, MANIFEST_TYPES)
                    .headers(headers -> {
                        if (!token.isEmpty()) headers.setBearerAuth(token);
                    })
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
