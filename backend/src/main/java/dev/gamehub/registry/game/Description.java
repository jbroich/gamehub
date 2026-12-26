package dev.gamehub.registry.game;

import java.util.Optional;
import java.util.regex.Pattern;

/** Plain text about a game. May be empty and may contain line breaks. */
record Description(String value) {

    private static final int MAX_LENGTH = 500;

    /** Invisible characters could hide or reverse parts of the text. Joiners in emojis are harmless. */
    private static final Pattern FORBIDDEN = Pattern.compile("[\\p{Cc}\\p{Cs}\\p{Co}\\p{Cn}\\p{Cf}&&[^\\n\\u200D]]");

    static Optional<Description> parse(String enteredText) {
        if (enteredText == null) return Optional.empty();
        var description = enteredText.replace("\r\n", "\n").strip();
        var isValid = description.codePointCount(0, description.length()) <= MAX_LENGTH
                && !FORBIDDEN.matcher(description).find();
        return isValid ? Optional.of(new Description(description)) : Optional.empty();
    }
}
