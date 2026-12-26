package dev.gamehub.registry;

/** What it takes to run a version of a game, as an admin approved it. */
public record InstanceRequirements(
        String imageReference, String imageDigest, int port, String healthEndpoint, int cpuMillis, int memoryMib) {}
