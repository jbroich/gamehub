package dev.gamehub.orchestrator;

import java.net.URI;
import java.time.Duration;
import java.util.Map;

/**
 * What to start.
 *
 * @param imageDigest decides which image runs, whatever the tag in the reference stands for by now
 * @param hasPrivateImage whether it takes the login of the hub to load the image, see ADR 033
 * @param publicAddress where browsers reach the instance, without a path
 * @param maxLifetime after which the instance has to end on its own, even if the hub never comes back
 * @param environment what the instance learns from the hub, see GAME_CONTRACT.md. Contains the instance token.
 */
public record InstanceSpec(
        SessionId sessionId,
        String imageReference,
        String imageDigest,
        boolean hasPrivateImage,
        URI publicAddress,
        int port,
        String healthEndpoint,
        int cpuMillis,
        int memoryMib,
        Duration maxLifetime,
        Map<String, String> environment) {

    public InstanceSpec {
        environment = Map.copyOf(environment);
    }

    /** With the digest instead of the tag, because somebody may have moved the tag since the approval. */
    public String toImageName() {
        return imageReference.substring(0, imageReference.lastIndexOf(':')) + "@" + imageDigest;
    }

    /** Records print all their values, and the instance token must not end up in a log. */
    @Override
    public String toString() {
        return "InstanceSpec[" + sessionId.toInstanceName() + ", " + imageReference + "@" + imageDigest + "]";
    }
}
