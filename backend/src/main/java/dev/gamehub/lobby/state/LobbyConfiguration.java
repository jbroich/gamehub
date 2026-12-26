package dev.gamehub.lobby.state;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Scheduling makes Spring call the methods with {@code @Scheduled}. */
@Configuration
@EnableConfigurationProperties(LobbyProperties.class)
@EnableScheduling
class LobbyConfiguration {}
