package dev.gamehub.lobby.push;

import static java.nio.charset.StandardCharsets.US_ASCII;

import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Encrypts a message so that only the browser can read it and not the push service in between, see RFC 8291. Only
 * combines what Java brings along, and is tested with the example of the RFC.
 */
final class PushEncryption {

    static final int AUTH_SECRET_LENGTH = 16;

    private static final int SALT_LENGTH = 16;
    private static final int KEY_LENGTH = 16;
    private static final int NONCE_LENGTH = 12;
    private static final int TAG_LENGTH_BITS = 128;
    private static final int RECORD_SIZE = 4096;

    /** Marks the end of the only record. */
    private static final byte LAST_RECORD = 2;

    private static final SecureRandom RANDOM = new SecureRandom();

    private PushEncryption() {}

    /** @param message much shorter than one record */
    static byte[] encrypt(byte[] message, ECPublicKey browserKey, byte[] authSecret) throws GeneralSecurityException {
        var salt = new byte[SALT_LENGTH];
        RANDOM.nextBytes(salt);
        return encrypt(message, browserKey, authSecret, EllipticCurve.generateKeyPair(), salt);
    }

    /** @param messageKeys only for this message */
    static byte[] encrypt(byte[] message, ECPublicKey browserKey, byte[] authSecret, KeyPair messageKeys, byte[] salt)
            throws GeneralSecurityException {
        var encodedMessageKey = EllipticCurve.encodePoint((ECPublicKey) messageKeys.getPublic());
        var agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(messageKeys.getPrivate());
        agreement.doPhase(browserKey, true);

        var keyInfo = concatenate(
                "WebPush: info\0".getBytes(US_ASCII), EllipticCurve.encodePoint(browserKey), encodedMessageKey);
        var inputKey = expand(calculateHmac(authSecret, agreement.generateSecret()), keyInfo, 32);
        var pseudoRandomKey = calculateHmac(salt, inputKey);
        var contentKey = expand(pseudoRandomKey, "Content-Encoding: aes128gcm\0".getBytes(US_ASCII), KEY_LENGTH);
        var nonce = expand(pseudoRandomKey, "Content-Encoding: nonce\0".getBytes(US_ASCII), NONCE_LENGTH);

        var cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(
                Cipher.ENCRYPT_MODE,
                new SecretKeySpec(contentKey, "AES"),
                new GCMParameterSpec(TAG_LENGTH_BITS, nonce));
        var encryptedMessage = cipher.doFinal(concatenate(message, new byte[] {LAST_RECORD}));

        var recordSize = ByteBuffer.allocate(Integer.BYTES).putInt(RECORD_SIZE).array();
        return concatenate(
                salt, recordSize, new byte[] {(byte) encodedMessageKey.length}, encodedMessageKey, encryptedMessage);
    }

    /** The second half of HKDF (RFC 5869). One round is enough, because nothing here is longer than 32 bytes. */
    private static byte[] expand(byte[] pseudoRandomKey, byte[] info, int length) throws GeneralSecurityException {
        return Arrays.copyOf(calculateHmac(pseudoRandomKey, concatenate(info, new byte[] {1})), length);
    }

    private static byte[] calculateHmac(byte[] key, byte[] content) throws GeneralSecurityException {
        var hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(key, "HmacSHA256"));
        return hmac.doFinal(content);
    }

    private static byte[] concatenate(byte[]... parts) {
        var result = ByteBuffer.allocate(
                Arrays.stream(parts).mapToInt(part -> part.length).sum());
        for (var part : parts) result.put(part);
        return result.array();
    }
}
