package dev.gamehub.lobby.push;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A browser of a player that receives messages. */
@Entity
@Table(schema = "lobby", name = "push_subscription")
class PushSubscription {

    @Id
    private UUID id;

    private UUID userId;
    private String endpoint;
    private byte[] publicKey;
    private byte[] authSecret;
    private Instant createdAt;

    protected PushSubscription() {}

    String getEndpoint() {
        return endpoint;
    }

    byte[] getPublicKey() {
        return publicKey;
    }

    byte[] getAuthSecret() {
        return authSecret;
    }
}
