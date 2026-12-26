package dev.gamehub.registry.game;

import dev.gamehub.platform.VisibleText;
import java.util.Optional;

/** Plain text about a game. May be empty and may contain line breaks. */
public record Description(String value) {

    private static final int MAX_LENGTH = 500;

    public static Optional<Description> parse(String enteredText) {
        if (enteredText == null) return Optional.empty();
        var description = enteredText.replace("\r\n", "\n").strip();
        var isValid = description.codePointCount(0, description.length()) <= MAX_LENGTH
                && VisibleText.isCompletelyVisible(description.replace("\n", ""));
        return isValid ? Optional.of(new Description(description)) : Optional.empty();
    }
}
