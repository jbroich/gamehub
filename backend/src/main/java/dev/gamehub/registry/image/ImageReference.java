package dev.gamehub.registry.image;

/** The parts of an image reference such as {@code ghcr.io/developer/quiz-battle:1.0.0}. */
public record ImageReference(String registryName, String repository, String tag) {

    /** @param reference matches the pattern of the manifest schema, so it has a registry and a tag */
    public static ImageReference parse(String reference) {
        var repositoryStart = reference.indexOf('/') + 1;
        var tagSeparator = reference.lastIndexOf(':');
        return new ImageReference(
                reference.substring(0, repositoryStart - 1),
                reference.substring(repositoryStart, tagSeparator),
                reference.substring(tagSeparator + 1));
    }

    /** Whether both are in the same package, whatever their tags are. */
    public boolean isFromSamePackage(ImageReference otherReference) {
        return registryName.equals(otherReference.registryName) && repository.equals(otherReference.repository);
    }
}
