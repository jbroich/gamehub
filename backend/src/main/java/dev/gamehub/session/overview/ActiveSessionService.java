package dev.gamehub.session.overview;

import dev.gamehub.registry.GameDirectory;
import dev.gamehub.session.lifecycle.GameSession;
import dev.gamehub.session.lifecycle.GameSessionRepository;
import dev.gamehub.session.lifecycle.Participant;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Shows admins what is running. They cancel a session like its host does. */
@Service
class ActiveSessionService {

    private final GameSessionRepository sessionRepository;
    private final GameDirectory gameDirectory;

    ActiveSessionService(GameSessionRepository sessionRepository, GameDirectory gameDirectory) {
        this.sessionRepository = sessionRepository;
        this.gameDirectory = gameDirectory;
    }

    /** The oldest first, because that is the one somebody may have forgotten. */
    @Transactional(readOnly = true)
    List<ActiveSession> findActiveSessions() {
        return sessionRepository.findAllActive().stream()
                .map(this::describeSession)
                .toList();
    }

    private ActiveSession describeSession(GameSession session) {
        var game = gameDirectory.getGame(session.getGameId());
        var playerNames = session.getParticipants().values().stream()
                .map(Participant::getDisplayName)
                .filter(Objects::nonNull)
                .sorted()
                .toList();
        return new ActiveSession(
                session.getId(),
                game.slug(),
                game.name(),
                session.getStatus(),
                session.getCreatedAt(),
                session.getDeadlineAt(),
                playerNames);
    }
}
