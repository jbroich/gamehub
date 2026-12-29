package dev.gamehub.session.lifecycle;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.repository.Repository;

/** Whoever stores a round has locked its session. */
public interface GameRoundRepository extends Repository<GameRound, UUID> {

    GameRound save(GameRound round);

    Optional<GameRound> findBySessionIdAndNumber(UUID sessionId, int number);

    /** The last one that arrived, whatever its number is. */
    Optional<GameRound> findFirstBySessionIdOrderByEndedAtDescNumberDesc(UUID sessionId);

    int countBySessionId(UUID sessionId);
}
