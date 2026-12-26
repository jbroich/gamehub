package dev.gamehub.registry.manifest;

import dev.gamehub.registry.image.ImageReference;

/** A manifest that passed all checks, see GAME_CONTRACT.md. */
public record Manifest(
        String contractVersion,
        String gameName,
        String version,
        String image,
        int minPlayers,
        int maxPlayers,
        int port,
        String healthEndpoint,
        int cpuMillis,
        int memoryMib,
        int maxDurationMinutes) {

    public ImageReference parseImageReference() {
        return ImageReference.parse(image);
    }
}
