package dev.gamehub.registry.game;

import java.util.Arrays;
import java.util.HexFormat;
import java.util.Optional;

/** An image that browsers show without executing anything in it. */
public record PreviewImage(String contentType, byte[] content) {

    public static final int MAX_BYTES = 1024 * 1024;

    /** Recognizes the format by the first bytes, because the caller can claim anything. */
    public static Optional<PreviewImage> parse(byte[] content) {
        if (content.length > MAX_BYTES) return Optional.empty();
        var signature = HexFormat.of().formatHex(Arrays.copyOf(content, 12));
        if (signature.startsWith("89504e470d0a1a0a")) return Optional.of(new PreviewImage("image/png", content));
        if (signature.startsWith("ffd8ff")) return Optional.of(new PreviewImage("image/jpeg", content));
        // RIFF, four bytes with the size, then WEBP.
        if (signature.startsWith("52494646") && signature.endsWith("57454250")) {
            return Optional.of(new PreviewImage("image/webp", content));
        }
        return Optional.empty();
    }
}
