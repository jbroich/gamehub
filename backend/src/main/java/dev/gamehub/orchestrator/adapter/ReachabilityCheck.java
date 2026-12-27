package dev.gamehub.orchestrator.adapter;

import dev.gamehub.orchestrator.SessionId;
import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

/**
 * Finds out whether players would reach an instance, by asking for its health endpoint under its public address. That
 * includes Traefik, which only learns about a new instance after a moment.
 *
 * <p>Only for one thread at a time.
 */
public class ReachabilityCheck {

    private static final int OK = 200;

    private final Duration timeout;
    private final HttpClient httpClient;

    /** Once players could reach an instance, one slow answer of the game no longer matters. */
    private final Set<SessionId> readySessionIds = new HashSet<>();

    /** @param timeout how long an instance may take to answer */
    public ReachabilityCheck(Duration timeout) {
        this(timeout, HttpClient.newBuilder());
    }

    /**
     * Browsers know that everything under "localhost" is the own machine, but Java asks a DNS server for it. With
     * Traefik as the proxy, nobody has to look up the name.
     */
    public ReachabilityCheck(Duration timeout, URI traefikAddress) {
        this(
                timeout,
                HttpClient.newBuilder()
                        .proxy(ProxySelector.of(
                                new InetSocketAddress(traefikAddress.getHost(), traefikAddress.getPort()))));
    }

    private ReachabilityCheck(Duration timeout, HttpClient.Builder httpClientBuilder) {
        this.timeout = timeout;
        this.httpClient = httpClientBuilder.connectTimeout(timeout).build();
    }

    /**
     * Asks all of them at the same time, so that one slow game does not hold up the others.
     *
     * @param healthAddresses of all instances that are running. Any other is forgotten.
     */
    public Set<SessionId> findReady(Map<SessionId, URI> healthAddresses) {
        readySessionIds.retainAll(healthAddresses.keySet());
        var checks = new HashMap<SessionId, CompletableFuture<Boolean>>();
        healthAddresses.forEach((sessionId, healthAddress) -> {
            if (!readySessionIds.contains(sessionId)) checks.put(sessionId, isReachable(healthAddress));
        });
        checks.forEach((sessionId, check) -> {
            if (check.join()) readySessionIds.add(sessionId);
        });
        return Set.copyOf(readySessionIds);
    }

    private CompletableFuture<Boolean> isReachable(URI healthAddress) {
        var request = HttpRequest.newBuilder(healthAddress).timeout(timeout).build();
        return httpClient
                .sendAsync(request, BodyHandlers.discarding())
                .thenApply(response -> response.statusCode() == OK)
                // No connection is an answer as well: not yet.
                .exceptionally(failure -> false);
    }
}
