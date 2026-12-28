package dev.gamehub.lobby.live;

import dev.gamehub.platform.HubProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
class LiveConfiguration implements WebSocketConfigurer {

    private final LobbyWebSocketHandler lobbyHandler;
    private final LobbyHandshake lobbyHandshake;
    private final PlayerWebSocketHandler playerHandler;
    private final PlayerHandshake playerHandshake;
    private final HubProperties hubProperties;

    LiveConfiguration(
            LobbyWebSocketHandler lobbyHandler,
            LobbyHandshake lobbyHandshake,
            PlayerWebSocketHandler playerHandler,
            PlayerHandshake playerHandshake,
            HubProperties hubProperties) {
        this.lobbyHandler = lobbyHandler;
        this.lobbyHandshake = lobbyHandshake;
        this.playerHandler = playerHandler;
        this.playerHandshake = playerHandshake;
        this.hubProperties = hubProperties;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        var hubAddress = hubProperties.publicUrl().toString();
        registry.addHandler(lobbyHandler, "/ws/lobbies/{lobbyId}")
                .addInterceptors(lobbyHandshake)
                .setAllowedOrigins(hubAddress);
        registry.addHandler(playerHandler, "/ws/me")
                .addInterceptors(playerHandshake)
                .setAllowedOrigins(hubAddress);
    }
}
