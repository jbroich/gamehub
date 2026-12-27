package dev.gamehub.statistics.leaderboard;

import dev.gamehub.registry.GameDirectory;
import dev.gamehub.registry.GameSummary;
import dev.gamehub.session.CompletedSession;
import dev.gamehub.session.SessionHistory;
import dev.gamehub.statistics.leaderboard.Standings.Standing;
import dev.gamehub.user.AccountDeleted;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Calculates the leaderboards from the stored results every time. For a group of friends, that takes a few
 * milliseconds, and there is no second copy that could be wrong. See ADR 025.
 */
@Service
@EnableConfigurationProperties(LeaderboardProperties.class)
class LeaderboardService {

    private final SessionHistory sessionHistory;
    private final HiddenPlayerRepository hiddenPlayerRepository;
    private final GameDirectory gameDirectory;
    private final UserDirectory userDirectory;
    private final LeaderboardProperties properties;
    private final Clock clock;

    LeaderboardService(
            SessionHistory sessionHistory,
            HiddenPlayerRepository hiddenPlayerRepository,
            GameDirectory gameDirectory,
            UserDirectory userDirectory,
            LeaderboardProperties properties,
            Clock clock) {
        this.sessionHistory = sessionHistory;
        this.hiddenPlayerRepository = hiddenPlayerRepository;
        this.gameDirectory = gameDirectory;
        this.userDirectory = userDirectory;
        this.properties = properties;
        this.clock = clock;
    }

    enum Period {
        /** Since the first day of the current month. */
        MONTH,
        ALL
    }

    /** @param games everything that was played in this period, whatever game the entries are about */
    record Leaderboard(List<RankedGame> games, List<LeaderboardEntry> entries) {}

    record RankedGame(String slug, String name) {}

    /** @param rank the same for players who are equal */
    record LeaderboardEntry(int rank, String displayName, int points, int wins, int sessions, boolean you) {}

    /** @param gameSlug null for all games together */
    @Transactional(readOnly = true)
    Leaderboard getLeaderboard(String keycloakSubject, Period period, @Nullable String gameSlug) {
        var sessions = sessionHistory.findCompletedSessions(findStart(period));
        var games = sessions.stream()
                .map(CompletedSession::gameId)
                .distinct()
                .map(gameDirectory::getGame)
                .sorted(Comparator.comparing(GameSummary::name))
                .toList();
        var gameIds = games.stream()
                .filter(game -> gameSlug == null || game.slug().equals(gameSlug))
                .map(GameSummary::id)
                .toList();
        var standings = Standings.calculate(sessions.stream()
                .filter(session -> gameIds.contains(session.gameId()))
                .toList());
        return new Leaderboard(
                games.stream()
                        .map(game -> new RankedGame(game.slug(), game.name()))
                        .toList(),
                rank(standings, userDirectory.getUserId(keycloakSubject)));
    }

    private Instant findStart(Period period) {
        return switch (period) {
            case ALL -> Instant.EPOCH;
            case MONTH ->
                LocalDate.ofInstant(clock.instant(), properties.timeZone())
                        .withDayOfMonth(1)
                        .atStartOfDay(properties.timeZone())
                        .toInstant();
        };
    }

    /** Hidden players leave no gap, so that nobody can tell that somebody is missing. */
    private List<LeaderboardEntry> rank(List<Standing> standings, UUID ownUserId) {
        var hiddenUserIds = hiddenPlayerRepository.findUserIds();
        var displayNames = userDirectory.findDisplayNames(
                standings.stream().map(Standing::userId).toList());
        var visibleStandings = standings.stream()
                .filter(standing -> !hiddenUserIds.contains(standing.userId()))
                // Without players who are deleting their account right now.
                .filter(standing -> displayNames.containsKey(standing.userId()))
                .toList();
        var entries = new ArrayList<LeaderboardEntry>();
        for (var index = 0; index < visibleStandings.size(); index++) {
            var standing = visibleStandings.get(index);
            var isEqualToPrevious =
                    index > 0 && Standing.BEST_FIRST.compare(visibleStandings.get(index - 1), standing) == 0;
            entries.add(new LeaderboardEntry(
                    isEqualToPrevious ? entries.getLast().rank() : index + 1,
                    displayNames.get(standing.userId()),
                    standing.points(),
                    standing.wins(),
                    standing.sessions(),
                    standing.userId().equals(ownUserId)));
        }
        return entries;
    }

    @Transactional(readOnly = true)
    boolean isHidden(String keycloakSubject) {
        return hiddenPlayerRepository.existsByUserId(userDirectory.getUserId(keycloakSubject));
    }

    @Transactional
    void changeVisibility(String keycloakSubject, boolean hidden) {
        var userId = userDirectory.getUserId(keycloakSubject);
        if (hidden) hiddenPlayerRepository.hide(userId);
        else hiddenPlayerRepository.show(userId);
    }

    /** Within the transaction that deletes the account. The results have forgotten the player already. */
    @EventListener
    void removeReferences(AccountDeleted event) {
        hiddenPlayerRepository.show(event.userId());
    }
}
