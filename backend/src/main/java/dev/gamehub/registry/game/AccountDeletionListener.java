package dev.gamehub.registry.game;

import dev.gamehub.user.AccountDeleted;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Forgets who a game belonged to. The game itself stays, so that it does not disappear for everyone else. The module
 * {@code user} publishes the event within the transaction that deletes the profile.
 */
@Component
class AccountDeletionListener {

    private final GameRepository gameRepository;
    private final GameVersionRepository versionRepository;

    AccountDeletionListener(GameRepository gameRepository, GameVersionRepository versionRepository) {
        this.gameRepository = gameRepository;
        this.versionRepository = versionRepository;
    }

    @EventListener
    void removeReferences(AccountDeleted event) {
        gameRepository.removeOwner(event.userId());
        versionRepository.removeSubmitter(event.userId());
        versionRepository.removeReviewer(event.userId());
    }
}
