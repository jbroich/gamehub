package dev.gamehub.registry;

/**
 * What it takes to run a version of a game, as an admin approved it.
 *
 * @param hasPrivateImage whether it takes the login of the hub to load the image
 */
public record InstanceRequirements(
        String imageReference,
        String imageDigest,
        boolean hasPrivateImage,
        int port,
        String healthEndpoint,
        int cpuMillis,
        int memoryMib) {}
