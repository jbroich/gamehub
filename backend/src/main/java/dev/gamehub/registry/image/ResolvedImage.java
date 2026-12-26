package dev.gamehub.registry.image;

import java.util.Set;

/**
 * An image as it is right now.
 *
 * @param digest identifies exactly this content, whatever happens to the tag
 * @param platforms for example {@code linux/amd64}
 */
public record ResolvedImage(String digest, Set<String> platforms) {}
