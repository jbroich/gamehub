package dev.gamehub.lobby.news;

import dev.gamehub.lobby.call.GameCallService;
import dev.gamehub.lobby.friend.FriendPresences;
import dev.gamehub.user.UserDirectory;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PlayerNewsService {

    private final GameCallService gameCallService;
    private final FriendPresences friendPresences;
    private final UserDirectory userDirectory;

    PlayerNewsService(GameCallService gameCallService, FriendPresences friendPresences, UserDirectory userDirectory) {
        this.gameCallService = gameCallService;
        this.friendPresences = friendPresences;
        this.userDirectory = userDirectory;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    PlayerNews describeOwnNews(String keycloakSubject) {
        return describeNews(userDirectory.getUserId(keycloakSubject));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PlayerNews describeNews(UUID userId) {
        return new PlayerNews(userId, gameCallService.findCalls(userId), friendPresences.describeFriends(userId));
    }
}
