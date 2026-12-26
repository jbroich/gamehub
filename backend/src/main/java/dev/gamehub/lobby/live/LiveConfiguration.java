package dev.gamehub.lobby.live;

import dev.gamehub.platform.HubProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
class LiveConfiguration implements WebSocketConfigurer {

    private final LobbyWebSocketHandler webSocketHandler;
    private final LobbyHandshake handshake;
    private final HubProperties hubProperties;

    LiveConfiguration(LobbyWebSocketHandler webSocketHandler, LobbyHandshake handshake, HubProperties hubProperties) {
        this.webSocketHandler = webSocketHandler;
        this.handshake = handshake;
        this.hubProperties = hubProperties;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(webSocketHandler, "/ws/lobbies/{lobbyId}")
                .addInterceptors(handshake)
                .setAllowedOrigins(hubProperties.publicUrl().toString());
    }
}
