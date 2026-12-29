package dev.gamehub.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpHeaders;

/**
 * Behaves like the large public registries: images need a token, private ones only get one with a login that may read
 * them, a wrong login is refused even for public images, and the content comes from another server that refuses requests
 * with a token.
 *
 * <p>Repositories that start with "private" belong to nobody the hub knows, those that start with "shared" can be read
 * with its login.
 */
public class TokenRegistryStub {

    public static final String NAME = "token.example.test";

    /** The same registry, but the login of the hub has expired. */
    public static final String NAME_WITH_EXPIRED_LOGIN = "expired.example.test";

    public static final String USERNAME = "hub";
    public static final String PASSWORD = "password-of-the-hub";

    private static final String PUBLIC_TOKEN = "token-for-public-images";
    private static final String HUB_TOKEN = "token-for-the-hub";
    private static final String CONFIGURATION_DIGEST = "sha256:" + "a".repeat(64);

    private final HttpServer server;

    public TokenRegistryStub() {
        try {
            server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        server.createContext("/token", this::answerTokenRequest);
        server.createContext("/v2/dev/", this::answerRegistryRequest);
        server.createContext("/storage", this::answerStorageRequest);
        server.start();
    }

    public String getAddress() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    public String getTokenUrl() {
        return getAddress() + "/token?service=stub";
    }

    private void answerTokenRequest(HttpExchange exchange) throws IOException {
        var query = exchange.getRequestURI().getQuery();
        var login = exchange.getRequestHeaders().getFirst("Authorization");
        if (login == null) {
            var isPublic = query.startsWith("service=stub&scope=repository:dev/")
                    && !query.contains("dev/private")
                    && !query.contains("dev/shared");
            send(exchange, isPublic ? 200 : 403, "{\"token\":\"" + PUBLIC_TOKEN + "\"}");
        } else {
            var isAllowed = login.equals(HttpHeaders.encodeBasicAuth(USERNAME, PASSWORD, null)
                            .transform(encodedLogin -> "Basic " + encodedLogin))
                    && !query.contains("dev/private");
            send(exchange, isAllowed ? 200 : 403, "{\"token\":\"" + HUB_TOKEN + "\"}");
        }
    }

    private void answerRegistryRequest(HttpExchange exchange) throws IOException {
        var path = exchange.getRequestURI().getPath();
        var requiredToken = path.startsWith("/v2/dev/shared") ? HUB_TOKEN : PUBLIC_TOKEN;
        if (!("Bearer " + requiredToken).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
            send(exchange, 401, "{}");
        } else if (path.startsWith("/v2/dev/busy/")) {
            send(exchange, 429, "{}");
        } else if (path.contains("/blobs/")) {
            exchange.getResponseHeaders().set("Location", getAddress() + "/storage");
            send(exchange, 307, "");
        } else if (path.startsWith("/v2/dev/single/")) {
            send(exchange, 200, "{\"config\":{\"digest\":\"" + CONFIGURATION_DIGEST + "\"}}");
        } else {
            send(exchange, 200, """
                    {"manifests":[
                        {"platform":{"os":"linux","architecture":"amd64"}},
                        {"platform":{"os":"linux","architecture":"arm64","variant":"v8"}},
                        {"platform":{"os":"unknown","architecture":"unknown"}}]}""");
        }
    }

    private void answerStorageRequest(HttpExchange exchange) throws IOException {
        var hasToken = exchange.getRequestHeaders().containsKey("Authorization");
        send(exchange, hasToken ? 400 : 200, "{\"os\":\"linux\",\"architecture\":\"amd64\"}");
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        var content = exchange.getRequestMethod().equals("HEAD") ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, content.length == 0 ? -1 : content.length);
        exchange.getResponseBody().write(content);
        exchange.close();
    }
}
