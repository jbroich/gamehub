package dev.gamehub.session.ticket;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Lets a participant enter an instance once. Called {@code ticket} in the Game API. */
public record OneTimeCode(String value) {

    /** 256 bits, so nobody can guess one. */
    private static final int RANDOM_BYTES = 32;

    private static final SecureRandom RANDOM = new SecureRandom();

    /** Only has characters that need no encoding in an address. */
    static OneTimeCode generate() {
        var randomBytes = new byte[RANDOM_BYTES];
        RANDOM.nextBytes(randomBytes);
        return new OneTimeCode(Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes));
    }

    /**
     * What the hub stores, so that nobody can enter a game with what they find in the database. A plain hash is enough,
     * because the code is random. Only passwords need a slow one.
     */
    String calculateHash() {
        try {
            var hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("Every Java installation supports SHA-256", exception);
        }
    }

    /** Records print all their values, and a code must not end up in a log. */
    @Override
    public String toString() {
        return "OneTimeCode[hidden]";
    }
}
