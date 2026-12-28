package dev.gamehub.lobby.push;

import java.math.BigInteger;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECFieldFp;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.InvalidKeySpecException;
import java.util.Arrays;

/** Keys on the curve P-256, the only one that browsers use for push messages. */
final class EllipticCurve {

    /** One byte for the form and 32 for each coordinate. */
    static final int POINT_LENGTH = 65;

    private static final byte UNCOMPRESSED = 4;
    private static final int COORDINATE_LENGTH = 32;

    private EllipticCurve() {}

    static KeyPair generateKeyPair() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"));
            return generator.generateKeyPair();
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Every Java has this curve", exception);
        }
    }

    static byte[] encodePoint(ECPublicKey publicKey) {
        var encodedPoint = new byte[POINT_LENGTH];
        encodedPoint[0] = UNCOMPRESSED;
        writeCoordinate(publicKey.getW().getAffineX(), encodedPoint, 1);
        writeCoordinate(publicKey.getW().getAffineY(), encodedPoint, 1 + COORDINATE_LENGTH);
        return encodedPoint;
    }

    private static void writeCoordinate(BigInteger coordinate, byte[] target, int position) {
        var bytes = coordinate.toByteArray();
        // Java adds a zero in front of some numbers and leaves out others.
        var length = Math.min(bytes.length, COORDINATE_LENGTH);
        System.arraycopy(bytes, bytes.length - length, target, position + COORDINATE_LENGTH - length, length);
    }

    /** Refuses everything that is not a point on the curve. */
    static ECPublicKey decodePoint(byte[] encodedPoint) throws InvalidKeySpecException {
        if (encodedPoint.length != POINT_LENGTH || encodedPoint[0] != UNCOMPRESSED) {
            throw new InvalidKeySpecException("Not an uncompressed point");
        }
        var x = new BigInteger(1, Arrays.copyOfRange(encodedPoint, 1, 1 + COORDINATE_LENGTH));
        var y = new BigInteger(1, Arrays.copyOfRange(encodedPoint, 1 + COORDINATE_LENGTH, POINT_LENGTH));
        var parameters = getParameters();
        requirePointOnCurve(x, y, parameters);
        try {
            return (ECPublicKey)
                    KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), parameters));
        } catch (InvalidKeySpecException exception) {
            throw exception;
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Every Java has this curve", exception);
        }
    }

    private static void requirePointOnCurve(BigInteger x, BigInteger y, ECParameterSpec parameters)
            throws InvalidKeySpecException {
        var curve = parameters.getCurve();
        var prime = ((ECFieldFp) curve.getField()).getP();
        var rightSide = x.pow(3).add(curve.getA().multiply(x)).add(curve.getB()).mod(prime);
        if (x.compareTo(prime) >= 0
                || y.compareTo(prime) >= 0
                || !y.pow(2).mod(prime).equals(rightSide)) {
            throw new InvalidKeySpecException("Not a point on the curve");
        }
    }

    static ECParameterSpec getParameters() {
        return ((ECPublicKey) ParametersHolder.ANY_KEY_PAIR.getPublic()).getParams();
    }

    /** Java only hands out the numbers of a curve together with a key. */
    private static final class ParametersHolder {
        private static final KeyPair ANY_KEY_PAIR = generateKeyPair();
    }
}
