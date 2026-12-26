package dev.gamehub.lobby.state;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/** Leads into a lobby. Players read it to each other, so it avoids characters that are easily confused. */
public record InviteCode(String value) {

    /** Without I, L, O, 0 and 1. */
    private static final String CHARACTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    private static final int LENGTH = 8;
    private static final Pattern VALID = Pattern.compile("[" + CHARACTERS + "]{" + LENGTH + "}");

    /** Not predictable, unlike {@link java.util.Random}. */
    private static final SecureRandom RANDOM = new SecureRandom();

    public static InviteCode generate() {
        var code = new StringBuilder();
        while (code.length() < LENGTH) {
            code.append(CHARACTERS.charAt(RANDOM.nextInt(CHARACTERS.length())));
        }
        return new InviteCode(code.toString());
    }

    /** Returns nothing if the text cannot be an invite code. */
    public static Optional<InviteCode> parse(String enteredText) {
        if (enteredText == null) return Optional.empty();
        var normalizedCode = enteredText.strip().toUpperCase(Locale.ROOT);
        return VALID.matcher(normalizedCode).matches() ? Optional.of(new InviteCode(normalizedCode)) : Optional.empty();
    }
}
