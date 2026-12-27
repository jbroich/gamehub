package dev.gamehub.user.invitation;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Lets somebody create an account once. Part of the link that an admin passes on. */
record InvitationCode(String value) {

    /** 256 bits, so nobody can guess one. */
    private static final int RANDOM_BYTES = 32;

    private static final SecureRandom RANDOM = new SecureRandom();

    /** Only has characters that need no encoding in an address. */
    static InvitationCode generate() {
        var randomBytes = new byte[RANDOM_BYTES];
        RANDOM.nextBytes(randomBytes);
        return new InvitationCode(Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes));
    }

    /** What the hub stores, so that nobody can create an account with what they find in the database. */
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
        return "InvitationCode[hidden]";
    }
}
