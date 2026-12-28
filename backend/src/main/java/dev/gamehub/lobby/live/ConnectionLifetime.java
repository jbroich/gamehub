package dev.gamehub.lobby.live;

import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.platform.LoginTokens;
import java.time.Clock;
import java.time.Duration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;

/** Afterwards, the page connects again and thereby checks the login, see ADR 020. */
@Component
class ConnectionLifetime {

    private final LoginTokens loginTokens;
    private final LobbyProperties properties;
    private final Clock clock;

    ConnectionLifetime(LoginTokens loginTokens, LobbyProperties properties, Clock clock) {
        this.loginTokens = loginTokens;
        this.properties = properties;
        this.clock = clock;
    }

    /** The token has only expired already if Keycloak did not answer. */
    Duration calculateLifetime(ServerHttpRequest request) {
        return loginTokens
                .findExpiry(((ServletServerHttpRequest) request).getServletRequest())
                .map(expiry -> Duration.between(clock.instant(), expiry))
                .filter(Duration::isPositive)
                .orElse(properties.outageConnectionLifetime());
    }
}
