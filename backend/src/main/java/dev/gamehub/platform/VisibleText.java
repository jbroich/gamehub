package dev.gamehub.platform;

import java.util.regex.Pattern;

/** Checks text that others get to see. */
public final class VisibleText {

    /** Control characters, reversed writing directions and the like. Joiners hold emojis together. */
    private static final Pattern INVISIBLE = Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Cn}&&[^\\u200D]]");

    private static final Pattern LETTER_OR_DIGIT = Pattern.compile("[\\p{L}\\p{N}]");

    private VisibleText() {}

    /** Whether everything in the text can be seen. PostgreSQL could not even store some of the other characters. */
    public static boolean isCompletelyVisible(String text) {
        return !INVISIBLE.matcher(text).find();
    }

    /** For text that is not worth an error. Line breaks and tabs become spaces. */
    public static String removeInvisible(String text) {
        return INVISIBLE.matcher(text.replaceAll("\\s+", " ")).replaceAll("").strip();
    }

    public static boolean hasLetterOrDigit(String text) {
        return LETTER_OR_DIGIT.matcher(text).find();
    }
}
