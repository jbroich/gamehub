package dev.gamehub.lobby.push;

import static java.nio.charset.StandardCharsets.UTF_8;

import dev.gamehub.platform.HubProperties;
import java.net.URI;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * With which the hub proves to a push service that a message comes from it, see RFC 8292. The hub creates the key once
 * and keeps it in its database, so that nobody has to set anything up. If it got lost, all browsers would have to
 * subscribe again.
 */
@Component
class PushKey {

    /** At most a day is allowed. */
    private static final Duration PROOF_LIFETIME = Duration.ofHours(12);

    private static final Base64.Encoder BASE64 = Base64.getUrlEncoder().withoutPadding();

    private final JdbcClient jdbcClient;
    private final HubProperties hubProperties;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    /** Never changes once it was read. */
    private volatile @Nullable KeyPair keyPair;

    PushKey(JdbcClient jdbcClient, HubProperties hubProperties, JsonMapper jsonMapper, Clock clock) {
        this.jdbcClient = jdbcClient;
        this.hubProperties = hubProperties;
        this.jsonMapper = jsonMapper;
        this.clock = clock;
    }

    /** In the form that browsers expect. */
    String getPublicKey() {
        return BASE64.encodeToString(
                EllipticCurve.encodePoint((ECPublicKey) getKeyPair().getPublic()));
    }

    /** The value of the header {@code Authorization} for this push service. */
    String createAuthorization(URI endpoint) throws GeneralSecurityException {
        var claims = Map.of(
                "aud", endpoint.getScheme() + "://" + endpoint.getAuthority(),
                "exp", clock.instant().plus(PROOF_LIFETIME).getEpochSecond(),
                // Whom to contact if something is wrong. An address of a page is enough.
                "sub", hubProperties.publicUrl().toString());
        var header = Map.of("typ", "JWT", "alg", "ES256");
        var content = encodeJson(header) + "." + encodeJson(claims);
        var signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initSign(getKeyPair().getPrivate());
        signature.update(content.getBytes(UTF_8));
        return "vapid t=" + content + "." + BASE64.encodeToString(signature.sign()) + ", k=" + getPublicKey();
    }

    private String encodeJson(Map<String, ?> content) {
        return BASE64.encodeToString(jsonMapper.writeValueAsBytes(content));
    }

    private KeyPair getKeyPair() {
        var knownKeyPair = keyPair;
        if (knownKeyPair == null) {
            knownKeyPair = loadOrCreateKeyPair();
            keyPair = knownKeyPair;
        }
        return knownKeyPair;
    }

    private KeyPair loadOrCreateKeyPair() {
        var newKeyPair = EllipticCurve.generateKeyPair();
        // If two requests are the first ones, only one of them wins, and both use its key.
        jdbcClient
                .sql("""
                        insert into lobby.push_key (public_key, private_key) values (:publicKey, :privateKey)
                        on conflict do nothing""")
                .param("publicKey", newKeyPair.getPublic().getEncoded())
                .param("privateKey", newKeyPair.getPrivate().getEncoded())
                .update();
        return jdbcClient
                .sql("select public_key, private_key from lobby.push_key")
                .query((row, rowNumber) -> decodeKeyPair(row.getBytes("public_key"), row.getBytes("private_key")))
                .single();
    }

    private static KeyPair decodeKeyPair(byte[] publicKey, byte[] privateKey) {
        try {
            var keyFactory = KeyFactory.getInstance("EC");
            return new KeyPair(
                    keyFactory.generatePublic(new X509EncodedKeySpec(publicKey)),
                    keyFactory.generatePrivate(new PKCS8EncodedKeySpec(privateKey)));
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("The stored key for push messages is broken", exception);
        }
    }
}
