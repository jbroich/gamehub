package dev.gamehub.support;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.net.http.WebSocketHandshakeException;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A page that has a WebSocket open and remembers everything it receives. */
public class WebSocketConnection {

    private static final JsonMapper JSON = new JsonMapper();

    private final List<JsonNode> messages = new CopyOnWriteArrayList<>();
    private final CompletableFuture<Integer> closeCode = new CompletableFuture<>();
    private final StringBuilder incompleteMessage = new StringBuilder();
    private WebSocket webSocket;
    private int refusalStatus;
    private volatile boolean isSilent;

    WebSocketConnection(HttpClient http, URI address, String cookieHeader, String origin) {
        var request = http.newWebSocketBuilder();
        if (!cookieHeader.isEmpty()) request.header("Cookie", cookieHeader);
        if (origin != null) request.header("Origin", origin);
        try {
            webSocket = request.buildAsync(address, new Listener()).join();
        } catch (CompletionException exception) {
            if (!(exception.getCause() instanceof WebSocketHandshakeException refusal)) throw exception;
            refusalStatus = refusal.getResponse().statusCode();
        }
    }

    /** The status of the answer if the hub did not accept the connection, otherwise 0. */
    public int getRefusalStatus() {
        return refusalStatus;
    }

    public List<JsonNode> getMessages() {
        return messages;
    }

    /** What the page shows now, or an empty object before the first message. */
    public JsonNode getLatestMessage() {
        return messages.isEmpty() ? JSON.createObjectNode() : messages.getLast();
    }

    /** Waits until the hub closes the connection. */
    public int awaitCloseCode() {
        return closeCode.orTimeout(15, TimeUnit.SECONDS).join();
    }

    public boolean isClosed() {
        return closeCode.isDone();
    }

    public void sendText(String text) {
        webSocket.sendText(text, true).join();
    }

    public void close() {
        webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "").join();
    }

    /** Like a browser that crashes: it does not say goodbye, but the operating system ends the connection. */
    public void loseConnection() {
        webSocket.abort();
    }

    /** Like a network that disappears: the connection stays open, but nobody answers anymore. */
    public void stopAnswering() {
        isSilent = true;
    }

    private class Listener implements WebSocket.Listener {

        @Override
        public CompletionStage<?> onText(WebSocket sender, CharSequence text, boolean isLast) {
            incompleteMessage.append(text);
            if (isLast) {
                messages.add(JSON.readTree(incompleteMessage.toString()));
                incompleteMessage.setLength(0);
            }
            if (!isSilent) sender.request(1);
            return null;
        }

        /** The client answers on its own, but only as long as it asks for more. */
        @Override
        public CompletionStage<?> onPing(WebSocket sender, ByteBuffer message) {
            if (!isSilent) sender.request(1);
            return null;
        }

        @Override
        public CompletionStage<?> onClose(WebSocket sender, int statusCode, String reason) {
            closeCode.complete(statusCode);
            return null;
        }

        @Override
        public void onError(WebSocket sender, Throwable error) {
            closeCode.complete(1006);
        }
    }
}
