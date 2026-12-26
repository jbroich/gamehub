package dev.gamehub.session.lifecycle;

import java.security.SecureRandom;
import java.util.Base64;

/** Identifies a participant within one session. Games cannot recognize anyone by it in another session. */
final class PlayerId {

    private static final int RANDOM_BYTES = 12;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PlayerId() {}

    static String generate() {
        var randomBytes = new byte[RANDOM_BYTES];
        RANDOM.nextBytes(randomBytes);
        return "p_" + Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
    }
}
