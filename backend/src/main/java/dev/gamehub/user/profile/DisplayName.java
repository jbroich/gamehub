package dev.gamehub.user.profile;

import java.text.Normalizer;
import java.util.Optional;
import java.util.regex.Pattern;

/** The name other players see. It is not unique. */
record DisplayName(String value) {

    private static final int MIN_LENGTH = 2;
    private static final int MAX_LENGTH = 20;

    /** Visible characters and spaces. Rules out control characters and reversed writing directions. */
    private static final Pattern VISIBLE = Pattern.compile("[\\p{L}\\p{M}\\p{N}\\p{P}\\p{S} ]+");

    private static final Pattern LETTER_OR_DIGIT = Pattern.compile("[\\p{L}\\p{N}]");

    /** Returns nothing if the text cannot be a name. */
    static Optional<DisplayName> parse(String enteredText) {
        if (enteredText == null) return Optional.empty();
        var normalizedName =
                Normalizer.normalize(enteredText, Normalizer.Form.NFC).strip().replaceAll(" {2,}", " ");
        var length = normalizedName.codePointCount(0, normalizedName.length());
        var isValid = length >= MIN_LENGTH
                && length <= MAX_LENGTH
                && VISIBLE.matcher(normalizedName).matches()
                && LETTER_OR_DIGIT.matcher(normalizedName).find();
        return isValid ? Optional.of(new DisplayName(normalizedName)) : Optional.empty();
    }
}
