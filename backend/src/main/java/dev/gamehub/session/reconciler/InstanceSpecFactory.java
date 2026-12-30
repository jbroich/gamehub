package dev.gamehub.session.reconciler;

import dev.gamehub.orchestrator.InstanceSpec;
import dev.gamehub.orchestrator.SessionId;
import dev.gamehub.platform.HubProperties;
import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.gameapi.InstanceTokens;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.SessionProperties;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Describes the instance of a session. The names of the variables are part of the contract, see GAME_CONTRACT.md. */
@Component
class InstanceSpecFactory {

    private final GameSessionRepository sessionRepository;
    private final GameDirectory gameDirectory;
    private final InstanceTokens instanceTokens;
    private final SessionProperties sessionProperties;
    private final ReconcilerProperties properties;
    private final HubProperties hubProperties;
    private final Clock clock;

    InstanceSpecFactory(
            GameSessionRepository sessionRepository,
            GameDirectory gameDirectory,
            InstanceTokens instanceTokens,
            SessionProperties sessionProperties,
            ReconcilerProperties properties,
            HubProperties hubProperties,
            Clock clock) {
        this.sessionRepository = sessionRepository;
        this.gameDirectory = gameDirectory;
        this.instanceTokens = instanceTokens;
        this.sessionProperties = sessionProperties;
        this.properties = properties;
        this.hubProperties = hubProperties;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    InstanceSpec createSpec(UUID sessionId) {
        var session = sessionRepository.findById(sessionId).orElseThrow();
        var requirements = gameDirectory.getInstanceRequirements(session.getGameVersionId());
        var publicAddress = sessionProperties.createInstanceAddress(session.getAddressName());
        var latestRemoval = session.getDeadlineAt().plus(properties.resultGracePeriod());
        return new InstanceSpec(
                new SessionId(sessionId),
                requirements.imageReference(),
                requirements.imageDigest(),
                requirements.hasPrivateImage(),
                URI.create(publicAddress),
                requirements.port(),
                requirements.healthEndpoint(),
                requirements.cpuMillis(),
                requirements.memoryMib(),
                Duration.between(clock.instant(), latestRemoval),
                Map.of(
                        "PORT", String.valueOf(requirements.port()),
                        "GAMEHUB_API_URL", properties.gameApiUrl().toString(),
                        "GAMEHUB_INSTANCE_TOKEN", instanceTokens.createToken(sessionId),
                        "GAMEHUB_SESSION_ID", sessionId.toString(),
                        "GAMEHUB_PUBLIC_URL", publicAddress,
                        "GAMEHUB_RETURN_URL", hubProperties.publicUrl() + "/lobby"));
    }
}
