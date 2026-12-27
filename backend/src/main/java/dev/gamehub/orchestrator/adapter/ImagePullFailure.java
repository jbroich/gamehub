package dev.gamehub.orchestrator.adapter;

import java.util.regex.Pattern;

/** Tells from the message of a failed download whether it is worth trying again. */
public final class ImagePullFailure {

    /**
     * How registries say that an image does not exist or is not public. Docker and Kubernetes pass the text on, but not
     * always with a matching status. Everything else, for example a lost network, may work with the next attempt.
     */
    private static final Pattern IMAGE_MISSING =
            Pattern.compile("not found|denied|unauthorized|manifest unknown", Pattern.CASE_INSENSITIVE);

    private ImagePullFailure() {}

    public static boolean isImageMissing(String message) {
        return IMAGE_MISSING.matcher(message).find();
    }
}
