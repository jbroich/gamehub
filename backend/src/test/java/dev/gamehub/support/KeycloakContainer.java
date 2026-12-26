package dev.gamehub.support;

import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;
import tools.jackson.databind.JsonNode;

/** Keycloak with the realm of the local environment, and what an admin does there. */
public class KeycloakContainer extends GenericContainer<KeycloakContainer> {

    /** The same version as in compose.yaml. */
    private static final DockerImageName IMAGE = DockerImageName.parse("quay.io/keycloak/keycloak:26.8.4");

    public KeycloakContainer() {
        super(IMAGE);
        withCommand("start-dev", "--import-realm");
        withEnv(Map.of("KC_BOOTSTRAP_ADMIN_USERNAME", "admin", "KC_BOOTSTRAP_ADMIN_PASSWORD", "admin-local"));
        withCopyFileToContainer(
                MountableFile.forHostPath("../local/keycloak/gamehub-realm.json"),
                "/opt/keycloak/data/import/gamehub-realm.json");
        withExposedPorts(8080);
        waitingFor(Wait.forHttp("/realms/gamehub").withStartupTimeout(Duration.ofMinutes(3)));
    }

    public String address() {
        return "http://localhost:" + getMappedPort(8080);
    }

    public String realmUrl() {
        return address() + "/realms/gamehub";
    }

    public void grantRole(String username, String role) {
        admin().post()
                .uri("/users/{id}/role-mappings/realm", userId(username))
                .contentType(MediaType.APPLICATION_JSON)
                .body(List.of(role(role)))
                .retrieve()
                .toBodilessEntity();
    }

    public void revokeRole(String username, String role) {
        admin().method(org.springframework.http.HttpMethod.DELETE)
                .uri("/users/{id}/role-mappings/realm", userId(username))
                .contentType(MediaType.APPLICATION_JSON)
                .body(List.of(role(role)))
                .retrieve()
                .toBodilessEntity();
    }

    public void setEnabled(String username, boolean enabled) {
        change(username, Map.of("username", username, "enabled", enabled));
    }

    public void setEmail(String username, String email) {
        change(username, Map.of("username", username, "email", email));
    }

    private void change(String username, Map<String, Object> user) {
        admin().put()
                .uri("/users/{id}", userId(username))
                .contentType(MediaType.APPLICATION_JSON)
                .body(user)
                .retrieve()
                .toBodilessEntity();
    }

    /** What Keycloak stores about a user, or nothing if the user does not exist. */
    public JsonNode user(String username) {
        return admin().get()
                .uri("/users?exact=true&username={name}", username)
                .retrieve()
                .body(JsonNode.class)
                .path(0);
    }

    public int openSessions(String username) {
        return admin().get()
                .uri("/users/{id}/sessions", userId(username))
                .retrieve()
                .body(JsonNode.class)
                .size();
    }

    /** Keycloak no longer answers, but keeps its state. */
    public void pause() {
        getDockerClient().pauseContainerCmd(getContainerId()).exec();
    }

    public void unpause() {
        getDockerClient().unpauseContainerCmd(getContainerId()).exec();
    }

    private String userId(String username) {
        return user(username).path("id").asString();
    }

    private JsonNode role(String name) {
        return admin().get().uri("/roles/{name}", name).retrieve().body(JsonNode.class);
    }

    private RestClient admin() {
        var form = new LinkedMultiValueMap<String, String>();
        form.setAll(Map.of(
                "grant_type", "password", "client_id", "admin-cli", "username", "admin", "password", "admin-local"));
        var token = RestClient.create()
                .post()
                .uri(URI.create(address() + "/realms/master/protocol/openid-connect/token"))
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(JsonNode.class)
                .path("access_token")
                .asString();
        return RestClient.builder()
                .baseUrl(address() + "/admin/realms/gamehub")
                .defaultHeaders(headers -> headers.setBearerAuth(token))
                .build();
    }
}
