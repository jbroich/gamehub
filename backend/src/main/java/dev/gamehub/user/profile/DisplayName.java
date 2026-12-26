package dev.gamehub.user.profile;

import java.text.Normalizer;
import java.util.Optional;
import java.util.regex.Pattern;

/** The name other players see. It is not unique. */
record DisplayName(String value) {

    private static final int SHORTEST = 2;
    private static final int LONGEST = 20;

    /** Visible characters and spaces. Rules out control characters and reversed writing directions. */
    private static final Pattern VISIBLE = Pattern.compile("[\\p{L}\\p{M}\\p{N}\\p{P}\\p{S} ]+");

    private static final Pattern LETTER_OR_DIGIT = Pattern.compile("[\\p{L}\\p{N}]");

    /** Returns nothing if the text cannot be a name. */
    static Optional<DisplayName> parse(String text) {
        if (text == null) return Optional.empty();
        var name = Normalizer.normalize(text, Normalizer.Form.NFC).strip().replaceAll(" {2,}", " ");
        var length = name.codePointCount(0, name.length());
        var valid = length >= SHORTEST
                && length <= LONGEST
                && VISIBLE.matcher(name).matches()
                && LETTER_OR_DIGIT.matcher(name).find();
        return valid ? Optional.of(new DisplayName(name)) : Optional.empty();
    }
}
