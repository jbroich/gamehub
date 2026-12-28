package dev.gamehub.lobby.push;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigInteger;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.InvalidKeySpecException;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class PushEncryptionTest {

    private static final String BROWSER_KEY =
            "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";

    private static byte[] decode(String text) {
        return Base64.getUrlDecoder().decode(text);
    }

    /** The example in appendix A of RFC 8291. Every browser has to understand exactly this. */
    @Test
    void theExampleOfTheStandardLeadsToTheSameBytes() throws GeneralSecurityException {
        var privateKey = KeyFactory.getInstance("EC")
                .generatePrivate(new ECPrivateKeySpec(
                        new BigInteger(1, decode("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")),
                        EllipticCurve.getParameters()));
        var publicKey = EllipticCurve.decodePoint(
                decode("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"));

        var encryptedMessage = PushEncryption.encrypt(
                "When I grow up, I want to be a watermelon".getBytes(UTF_8),
                EllipticCurve.decodePoint(decode(BROWSER_KEY)),
                decode("BTBZMqHH6r4Tts7J_aSIgg"),
                new KeyPair(publicKey, privateKey),
                decode("DGv6ra1nlYgDCS1FRnbzlw"));

        assertThat(encryptedMessage)
                .isEqualTo(decode("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml"
                        + "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT"
                        + "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"));
    }

    @Test
    void everyMessageLooksDifferent() throws GeneralSecurityException {
        var browserKey = EllipticCurve.decodePoint(decode(BROWSER_KEY));

        assertThat(PushEncryption.encrypt(new byte[10], browserKey, new byte[16]))
                .isNotEqualTo(PushEncryption.encrypt(new byte[10], browserKey, new byte[16]));
    }

    @Test
    void keysStayTheSameAfterTheyWereWritten() throws GeneralSecurityException {
        // Often enough that some coordinates begin with a zero.
        for (var repetition = 0; repetition < 1000; repetition++) {
            var publicKey = (ECPublicKey) EllipticCurve.generateKeyPair().getPublic();

            assertThat(EllipticCurve.decodePoint(EllipticCurve.encodePoint(publicKey))
                            .getW())
                    .isEqualTo(publicKey.getW());
        }
    }

    @Test
    void onlyPointsOnTheCurveAreKeys() {
        var changedPoint = decode(BROWSER_KEY);
        changedPoint[40]++;
        var otherForm = decode(BROWSER_KEY);
        otherForm[0] = 2;

        for (var noKey : new byte[][] {changedPoint, otherForm, new byte[0], new byte[65]}) {
            assertThatThrownBy(() -> EllipticCurve.decodePoint(noKey)).isInstanceOf(InvalidKeySpecException.class);
        }
    }
}
