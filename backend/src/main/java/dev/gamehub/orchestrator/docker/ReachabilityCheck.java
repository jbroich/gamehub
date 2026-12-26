package dev.gamehub.orchestrator.docker;

import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

/**
 * Finds out whether players would reach an instance, by asking for its health endpoint under its public address. That
 * includes Traefik, which only learns about a new container after a moment.
 */
class ReachabilityCheck {

    private static final int OK = 200;

    private final DockerProperties properties;
    private final HttpClient httpClient;

    ReachabilityCheck(DockerProperties properties) {
        this.properties = properties;
        var traefik = properties.traefikAddress();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(properties.reachabilityTimeout())
                // Browsers know that everything under "localhost" is the own machine, but Java asks a DNS server for
                // it. With Traefik as the proxy, nobody has to look up the name.
                .proxy(ProxySelector.of(new InetSocketAddress(traefik.getHost(), traefik.getPort())))
                .build();
    }

    /** Asks all of them at the same time, so that one slow game does not hold up the others. */
    <Key> Set<Key> findReachable(Map<Key, URI> healthAddresses) {
        var checks = new HashMap<Key, CompletableFuture<Boolean>>();
        healthAddresses.forEach((key, healthAddress) -> checks.put(key, isReachable(healthAddress)));
        return checks.entrySet().stream()
                .filter(check -> check.getValue().join())
                .map(Map.Entry::getKey)
                .collect(Collectors.toSet());
    }

    private CompletableFuture<Boolean> isReachable(URI healthAddress) {
        var request = HttpRequest.newBuilder(healthAddress)
                .timeout(properties.reachabilityTimeout())
                .build();
        return httpClient
                .sendAsync(request, BodyHandlers.discarding())
                .thenApply(response -> response.statusCode() == OK)
                // No connection is an answer as well: not yet.
                .exceptionally(failure -> false);
    }
}
