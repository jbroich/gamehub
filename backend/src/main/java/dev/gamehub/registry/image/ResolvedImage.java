package dev.gamehub.registry.image;

import java.util.Set;

/**
 * An image as it is right now.
 *
 * @param digest identifies exactly this content, whatever happens to the tag
 * @param platforms for example {@code linux/amd64}
 * @param isPrivate whether only the login of the hub leads to it
 */
public record ResolvedImage(String digest, Set<String> platforms, boolean isPrivate) {}
