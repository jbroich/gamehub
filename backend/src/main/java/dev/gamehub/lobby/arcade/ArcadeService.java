package dev.gamehub.lobby.arcade;

import dev.gamehub.lobby.arcade.ArcadeDetails.ArcadeVisitor;
import dev.gamehub.lobby.arcade.ArcadeDetails.OnlinePlayer;
import dev.gamehub.lobby.arcade.ArcadeVisitors.LatestGesture;
import dev.gamehub.lobby.arcade.Walk.Place;
import dev.gamehub.lobby.call.InvisiblePlayerRepository;
import dev.gamehub.lobby.call.OnlinePlayers;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.user.UserDirectory;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Lets players walk around and meet others who are online. See ADR 039. */
@Service
public class ArcadeService {

    private final ArcadeVisitors arcadeVisitors;
    private final OnlinePlayers onlinePlayers;
    private final InvisiblePlayerRepository invisiblePlayerRepository;
    private final UserDirectory userDirectory;
    private final ArcadeProperties properties;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    ArcadeService(
            ArcadeVisitors arcadeVisitors,
            OnlinePlayers onlinePlayers,
            InvisiblePlayerRepository invisiblePlayerRepository,
            UserDirectory userDirectory,
            ArcadeProperties properties,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.arcadeVisitors = arcadeVisitors;
        this.onlinePlayers = onlinePlayers;
        this.invisiblePlayerRepository = invisiblePlayerRepository;
        this.userDirectory = userDirectory;
        this.properties = properties;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    /** The names of everybody whom others may see. Changes far less often than where they walk. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<UUID, String> findVisiblePlayers() {
        var userIds = new HashSet<>(onlinePlayers.findUserIds());
        userIds.addAll(arcadeVisitors.findUserIds());
        userIds.removeAll(invisiblePlayerRepository.findInvisible(userIds));
        return userDirectory.findDisplayNames(userIds);
    }

    /** @param visiblePlayers from {@link #findVisiblePlayers}, without asking the database for every step */
    public ArcadeDetails describeArcade(UUID viewerUserId, Map<UUID, String> visiblePlayers) {
        var walks = arcadeVisitors.findWalks();
        var gestures = arcadeVisitors.findGestures();
        var now = clock.instant();
        var visitors = new ArrayList<ArcadeVisitor>();
        var elsewhere = new ArrayList<OnlinePlayer>();
        visiblePlayers.forEach((userId, displayName) -> {
            if (userId.equals(viewerUserId)) return;
            var walk = walks.get(userId);
            if (walk == null) {
                elsewhere.add(new OnlinePlayer(userId, displayName));
                return;
            }
            var place = walk.locate(now, properties.walkingSpeed());
            var target = walk.target();
            var gesture = gestures.getOrDefault(userId, LatestGesture.NONE);
            visitors.add(new ArcadeVisitor(
                    userId,
                    displayName,
                    place.x(),
                    place.z(),
                    target.x(),
                    target.z(),
                    gesture.gesture(),
                    gesture.count()));
        });
        visitors.sort(Comparator.comparing(ArcadeVisitor::displayName, String.CASE_INSENSITIVE_ORDER));
        elsewhere.sort(Comparator.comparing(OnlinePlayer::displayName, String.CASE_INSENSITIVE_ORDER));
        return new ArcadeDetails(
                properties.walkingSpeed(), visiblePlayers.containsKey(viewerUserId), visitors, elsewhere);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    ArcadeDetails getArcade(String keycloakSubject) {
        return describeArcade(userDirectory.getUserId(keycloakSubject), findVisiblePlayers());
    }

    /**
     * Where a player starts comes from their page, because it has been a moment since they started to walk. Nobody gains
     * anything by claiming to be somewhere else.
     */
    void startWalk(String keycloakSubject, Place start, Place target) {
        if (!isInReach(start) || !isInReach(target)) {
            throw new ProblemException(HttpStatus.BAD_REQUEST, "INVALID_PLACE", "This place is outside of the arcade");
        }
        var userId = userDirectory.getUserId(keycloakSubject);
        if (!arcadeVisitors.startWalk(userId, new Walk(start, target, clock.instant()))) throw createAbsenceProblem();
        eventPublisher.publishEvent(new ArcadeChanged());
    }

    void makeGesture(String keycloakSubject, Gesture gesture) {
        if (!arcadeVisitors.makeGesture(userDirectory.getUserId(keycloakSubject), gesture)) {
            throw createAbsenceProblem();
        }
        eventPublisher.publishEvent(new ArcadeChanged());
    }

    private static ProblemException createAbsenceProblem() {
        return new ProblemException(HttpStatus.CONFLICT, "NOT_IN_ARCADE", "Only visitors can do this in the arcade");
    }

    /** Also refuses what is not a number. */
    private boolean isInReach(Place place) {
        return Math.abs(place.x()) <= properties.maxDistance() && Math.abs(place.z()) <= properties.maxDistance();
    }
}
