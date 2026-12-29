package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import dev.gamehub.support.ImageRegistryContainer;
import dev.gamehub.support.TokenRegistryStub;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** What developers and admins do with games. Each test works on a game of its own. Other modules get their games here. */
public abstract class RegistryTest extends HubTest {

    protected static final ImageRegistryContainer IMAGE_REGISTRY = new ImageRegistryContainer();

    private static final TokenRegistryStub TOKEN_REGISTRY = new TokenRegistryStub();

    private static final JsonMapper JSON = new JsonMapper();

    static {
        IMAGE_REGISTRY.start();
    }

    @DynamicPropertySource
    static void registerImageRegistry(DynamicPropertyRegistry registry) {
        registry.add("gamehub.registry.timeout", () -> "2s");
        registry.add("gamehub.registry.image-registries[0].name", () -> ImageRegistryContainer.NAME);
        registry.add("gamehub.registry.image-registries[0].api-url", IMAGE_REGISTRY::getAddress);
        registry.add("gamehub.registry.image-registries[1].name", () -> "down.example.test");
        // Nothing listens on this port.
        registry.add("gamehub.registry.image-registries[1].api-url", () -> "http://localhost:1");
        registry.add("gamehub.registry.image-registries[2].name", () -> TokenRegistryStub.NAME);
        registry.add("gamehub.registry.image-registries[2].api-url", TOKEN_REGISTRY::getAddress);
        registry.add("gamehub.registry.image-registries[2].token-url", TOKEN_REGISTRY::getTokenUrl);
        registry.add("gamehub.registry.image-registries[3].name", () -> TokenRegistryStub.NAME_WITH_EXPIRED_LOGIN);
        registry.add("gamehub.registry.image-registries[3].api-url", TOKEN_REGISTRY::getAddress);
        registry.add("gamehub.registry.image-registries[3].token-url", TOKEN_REGISTRY::getTokenUrl);
        registry.add("gamehub.registry.logins[0].registry", () -> TokenRegistryStub.NAME);
        registry.add("gamehub.registry.logins[0].username", () -> TokenRegistryStub.USERNAME);
        registry.add("gamehub.registry.logins[0].password", () -> TokenRegistryStub.PASSWORD);
        registry.add("gamehub.registry.logins[1].registry", () -> TokenRegistryStub.NAME_WITH_EXPIRED_LOGIN);
        registry.add("gamehub.registry.logins[1].username", () -> TokenRegistryStub.USERNAME);
        registry.add("gamehub.registry.logins[1].password", () -> "expired");
    }

    protected Browser developer;
    protected Browser admin;
    protected String slug;

    @BeforeEach
    void openBrowsers() {
        developer = openBrowser().login("dev");
        admin = openBrowser().login("admin");
        slug = "game-" + UUID.randomUUID().toString().substring(0, 8);
    }

    protected static String toJson(Object content) {
        return JSON.writeValueAsString(content);
    }

    protected Browser.Page createGame() {
        return developer.callApi(
                "POST", "/api/v1/developer/games", toJson(Map.of("slug", slug, "description", "A test game")));
    }

    protected Map<String, Object> createManifest(String version) {
        return new HashMap<>(Map.ofEntries(
                Map.entry("contractVersion", "1"),
                Map.entry("id", slug),
                Map.entry("name", "Test Game " + version),
                Map.entry("version", version),
                Map.entry("image", ImageRegistryContainer.NAME + "/dev/" + slug + ":" + version),
                Map.entry("minPlayers", 2),
                Map.entry("maxPlayers", 8),
                Map.entry("port", 8080),
                Map.entry("healthEndpoint", "/health"),
                Map.entry("resources", Map.of("cpu", "250m", "memory", "256Mi")),
                Map.entry("maxSessionDurationMinutes", 60)));
    }

    protected Browser.Page submit(Map<String, Object> manifest) {
        return developer.callApi("POST", "/api/v1/developer/games/" + slug + "/versions", toJson(manifest));
    }

    /** Of an image that is always there, in a registry that works like the large public ones. */
    protected Browser.Page submitFromTokenRegistry(String registryName, String repository, String version) {
        var manifest = createManifest(version);
        manifest.put("image", registryName + "/dev/" + repository + ":" + version);
        return submit(manifest);
    }

    /** Uploads the image and submits the manifest. Returns the submitted version. */
    protected JsonNode submitVersion(String version) {
        IMAGE_REGISTRY.pushImage("dev/" + slug, version, version, "amd64", "arm64");
        var answer = submit(createManifest(version));
        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        return answer.parseJson();
    }

    protected JsonNode approveVersion(String version) {
        var submittedVersion = submitVersion(version);
        assertThat(approve(submittedVersion).status()).isEqualTo(204);
        return submittedVersion;
    }

    protected Browser.Page approve(JsonNode version) {
        return admin.callApi(
                "POST", "/api/v1/admin/versions/" + version.path("id").asString() + "/approve", null);
    }

    protected void setGameStatus(String status) {
        var answer = admin.callApi("PUT", "/api/v1/admin/games/" + slug + "/status", toJson(Map.of("status", status)));
        assertThat(answer.status()).isEqualTo(204);
    }

    protected Browser.Page withdrawAsDeveloper(String version) {
        return developer.callApi(
                "POST", "/api/v1/developer/games/" + slug + "/versions/" + version + "/withdraw", null);
    }

    /** The game as its developer sees it. */
    protected JsonNode findOwnGame() {
        for (var game : developer.callApi("/api/v1/developer/games").parseJson()) {
            if (game.path("slug").asString().equals(slug)) return game;
        }
        throw new AssertionError("The developer has no game " + slug);
    }

    /** The version visitors would play, or an empty text if the game is not in the catalog. */
    protected String findPlayableVersion() {
        var answer = openBrowser().callApi("/api/v1/games/" + slug);
        return answer.status() == 404 ? "" : answer.parseJson().path("version").asString();
    }
}
