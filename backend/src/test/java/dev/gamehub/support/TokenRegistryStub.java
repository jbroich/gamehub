package dev.gamehub.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

/**
 * Behaves like the large public registries: images need a token, private ones get none, and the content comes from
 * another server that refuses requests with a token.
 */
public class TokenRegistryStub {

    public static final String NAME = "token.example.test";

    private static final String TOKEN = "token-for-public-images";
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
        var isPublic = query.startsWith("service=stub&scope=repository:dev/") && !query.contains("private");
        send(exchange, isPublic ? 200 : 403, "{\"token\":\"" + TOKEN + "\"}");
    }

    private void answerRegistryRequest(HttpExchange exchange) throws IOException {
        var path = exchange.getRequestURI().getPath();
        if (!("Bearer " + TOKEN).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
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
        var content = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, content.length == 0 ? -1 : content.length);
        exchange.getResponseBody().write(content);
        exchange.close();
    }
}
