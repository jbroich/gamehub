package dev.gamehub.support;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.Transferable;
import org.testcontainers.utility.DockerImageName;

/** A real image registry. The images in it consist of nothing but their descriptions, which is all the hub reads. */
public class ImageRegistryContainer extends GenericContainer<ImageRegistryContainer> {

    /** What manifests in the tests call this registry. */
    public static final String NAME = "registry.example.test";

    private static final String IMAGE_MANIFEST = "application/vnd.oci.image.manifest.v1+json";
    private static final String IMAGE_INDEX = "application/vnd.oci.image.index.v1+json";

    public ImageRegistryContainer() {
        super(DockerImageName.parse("registry:3.1.5"));
        withEnv("REGISTRY_STORAGE_DELETE_ENABLED", "true");
        withEnv("OTEL_TRACES_EXPORTER", "none");
        withExposedPorts(5000);
        waitingFor(Wait.forHttp("/v2/"));
    }

    /** From now on, nobody can read or upload anything without this login. */
    public ImageRegistryContainer withLogin(String username, String password) {
        withEnv("REGISTRY_AUTH", "htpasswd");
        withEnv("REGISTRY_AUTH_HTPASSWD_REALM", "test");
        withEnv("REGISTRY_AUTH_HTPASSWD_PATH", "/logins");
        withCopyToContainer(Transferable.of(username + ":" + new BCryptPasswordEncoder().encode(password)), "/logins");
        return waitingFor(Wait.forHttp("/v2/").forStatusCode(401));
    }

    public String getAddress() {
        return "http://localhost:" + getMappedPort(5000);
    }

    /**
     * Uploads an image for several architectures and returns its digest.
     *
     * @param content makes the difference between two images with the same name
     */
    public String pushImage(String repository, String tag, String content, String... architectures) {
        var entries = Arrays.stream(architectures)
                .map(architecture -> {
                    var manifest = createManifest(repository, content, architecture);
                    var digest = putManifest(repository, calculateDigest(manifest), manifest, IMAGE_MANIFEST);
                    return """
                            {"mediaType":"%s","digest":"%s","size":%d,"platform":{"os":"linux","architecture":"%s"}}""".formatted(IMAGE_MANIFEST, digest, manifest.length(), architecture);
                })
                .collect(Collectors.joining(","));
        var index = """
                {"schemaVersion":2,"mediaType":"%s","manifests":[%s]}""".formatted(IMAGE_INDEX, entries);
        return putManifest(repository, tag, index, IMAGE_INDEX);
    }

    /** Uploads an image without an index, like a simple docker build does. */
    public String pushSingleImage(String repository, String tag, String architecture) {
        return putManifest(repository, tag, createManifest(repository, tag, architecture), IMAGE_MANIFEST);
    }

    public void deleteImage(String repository, String digest) {
        createRestClient()
                .delete()
                .uri("/v2/" + repository + "/manifests/" + digest)
                .retrieve()
                .toBodilessEntity();
    }

    private String createManifest(String repository, String content, String architecture) {
        var configuration = """
                {"os":"linux","architecture":"%s","config":{"Labels":{"content":"%s"}},"rootfs":{"type":"layers","diff_ids":[]}}""".formatted(architecture, content);
        return """
                {"schemaVersion":2,"mediaType":"%s","config":{"mediaType":"application/vnd.oci.image.config.v1+json","digest":"%s","size":%d},"layers":[]}""".formatted(IMAGE_MANIFEST, putBlob(repository, configuration), configuration.length());
    }

    private String putBlob(String repository, String blob) {
        var digest = calculateDigest(blob);
        var uploadAddress = createRestClient()
                .post()
                .uri("/v2/" + repository + "/blobs/uploads/")
                .retrieve()
                .toBodilessEntity()
                .getHeaders()
                .getLocation();
        RestClient.create()
                .put()
                .uri(URI.create(uploadAddress + "&digest=" + digest))
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(blob.getBytes(StandardCharsets.UTF_8))
                .retrieve()
                .toBodilessEntity();
        return digest;
    }

    private String putManifest(String repository, String tagOrDigest, String manifest, String mediaType) {
        createRestClient()
                .put()
                .uri("/v2/" + repository + "/manifests/" + tagOrDigest)
                .contentType(MediaType.parseMediaType(mediaType))
                .body(manifest.getBytes(StandardCharsets.UTF_8))
                .retrieve()
                .toBodilessEntity();
        return calculateDigest(manifest);
    }

    private RestClient createRestClient() {
        return RestClient.create(getAddress());
    }

    private static String calculateDigest(String content) {
        try {
            var hash = MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
            return "sha256:" + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException exception) {
            throw new AssertionError(exception);
        }
    }
}
