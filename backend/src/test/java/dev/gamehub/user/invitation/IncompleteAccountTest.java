package dev.gamehub.user.invitation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import dev.gamehub.platform.HubProperties;
import dev.gamehub.platform.ProblemException;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** With a stand-in for Keycloak, because the real one does not fail between two calls on request. */
class IncompleteAccountTest {

    private final List<String> calls = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private String availableRoles = "[]";
    private int mappingStatus = 204;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/", this::answer);
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    private void answer(HttpExchange exchange) throws IOException {
        var call = exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath();
        calls.add(call);
        if (call.endsWith("/token")) {
            send(exchange, 200, "{\"access_token\":\"token\"}");
        } else if (call.equals("POST /admin/users")) {
            // The address for admins, which leads nowhere from here.
            exchange.getResponseHeaders().set("Location", "http://admin.example.test:1/admin/users/user-1");
            send(exchange, 201, "");
        } else if (call.endsWith("/available")) {
            send(exchange, 200, availableRoles);
        } else if (call.startsWith("POST")) {
            send(exchange, mappingStatus, "");
        } else {
            send(exchange, 204, "");
        }
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        var content = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, content.length == 0 ? -1 : content.length);
        exchange.getResponseBody().write(content);
        exchange.close();
    }

    private void createDeveloper() {
        var address = "http://localhost:" + server.getAddress().getPort();
        var keycloak = new HubProperties.Keycloak(
                URI.create(address + "/realm"), "hub", "secret", Duration.ofSeconds(2), Duration.ofSeconds(2));
        var hubProperties = new HubProperties(URI.create("http://hub.example.test"), Duration.ofDays(1), keycloak);
        var invitationProperties = new InvitationProperties(
                Duration.ofDays(7), Duration.ofMinutes(15), 20, URI.create(address + "/admin"), "accounts", "secret");
        new KeycloakAccounts(hubProperties, invitationProperties)
                .createAccount("lena", "correct horse", Set.of("DEVELOPER"));
    }

    @Test
    void aCompleteAccountStays() {
        availableRoles = "[{\"id\":\"1\",\"name\":\"DEVELOPER\"},{\"id\":\"2\",\"name\":\"ADMIN\"}]";

        createDeveloper();

        assertThat(calls)
                .contains("POST /admin/users/user-1/role-mappings/realm")
                .noneMatch(this::isDeletion);
    }

    /** Otherwise the username would be taken, and nobody would know that the role is missing. */
    @Test
    void anAccountWithoutItsRoleIsDeletedAgain() {
        assertThatThrownBy(this::createDeveloper).isInstanceOf(ProblemException.class);

        assertThat(calls).contains("DELETE /admin/users/user-1");
    }

    @Test
    void anAccountWhoseRoleIsRefusedIsDeletedAgain() {
        availableRoles = "[{\"id\":\"1\",\"name\":\"DEVELOPER\"}]";
        mappingStatus = 403;

        assertThatThrownBy(this::createDeveloper).isInstanceOf(ProblemException.class);

        assertThat(calls).contains("DELETE /admin/users/user-1");
    }

    private boolean isDeletion(String call) {
        return call.startsWith("DELETE");
    }
}
