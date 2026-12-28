package dev.gamehub.lobby.live;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import dev.gamehub.lobby.live.LobbyHandshake.Admission;
import dev.gamehub.lobby.state.LobbyDetails;
import dev.gamehub.lobby.state.LobbyDetails.LobbyMember;
import dev.gamehub.lobby.state.LobbyPresence;
import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.lobby.state.LobbyStatus;
import dev.gamehub.lobby.state.LobbyVisibility;
import dev.gamehub.session.Participation;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import tools.jackson.databind.json.JsonMapper;

/** Unfortunate moments that cannot be brought about from the outside. */
class LobbyAudiencesTest {

    private static final int PATIENCE = 2000;

    private final UUID lobbyId = UUID.randomUUID();
    private final UUID mia = UUID.randomUUID();
    private final UUID jonas = UUID.randomUUID();

    private final LobbySnapshotService snapshotService = mock(LobbySnapshotService.class);
    private final LobbyPresence lobbyPresence = mock(LobbyPresence.class);
    private final TaskScheduler taskScheduler = mock(TaskScheduler.class);
    private final LobbyAudiences lobbyAudiences = new LobbyAudiences(
            snapshotService, lobbyPresence, mock(LobbyProperties.class), taskScheduler, new JsonMapper());

    @AfterEach
    void stopSending() throws InterruptedException {
        lobbyAudiences.stopSending();
    }

    private LobbySnapshot createSnapshot(UUID... userIds) {
        var members = Stream.of(userIds)
                .map(userId -> new LobbyMember(userId, "name", false, false, false, true, Participation.NONE))
                .toList();
        return new LobbySnapshot(
                new LobbyDetails(lobbyId, "ABCD2345", LobbyVisibility.PUBLIC, LobbyStatus.OPEN, 1, null, members, null),
                Set.of(),
                false);
    }

    private WebSocketSession createPage() {
        var page = mock(WebSocketSession.class);
        when(page.isOpen()).thenReturn(true);
        when(page.getId()).thenReturn(UUID.randomUUID().toString());
        return page;
    }

    private void openLobby(UUID userId, WebSocketSession page) {
        lobbyAudiences.addConnection(lobbyId, new LobbyConnection(userId, page, lobbyAudiences.getExecutor()));
    }

    @Test
    void whoeverJoinsWhileTheLobbyIsBeingReadIsNotSentAway() throws IOException {
        var miasPage = createPage();
        var jonasPage = createPage();
        var isFirstRun = new AtomicBoolean(true);
        when(snapshotService.takeSnapshot(lobbyId)).thenAnswer(invocation -> {
            if (!isFirstRun.getAndSet(false)) return createSnapshot(mia, jonas);
            openLobby(jonas, jonasPage);
            return createSnapshot(mia);
        });

        openLobby(mia, miasPage);

        verify(jonasPage, timeout(PATIENCE)).sendMessage(any(TextMessage.class));
        verify(jonasPage, after(100).never()).close(any());
    }

    @Test
    void pagesConnectAgainIfTheLobbyCannotBeRead() throws IOException {
        var page = createPage();
        when(snapshotService.takeSnapshot(lobbyId)).thenThrow(new QueryTimeoutException("too slow"));

        openLobby(mia, page);

        verify(page, timeout(PATIENCE)).close(CloseStatus.SERVER_ERROR);
        verify(page, never()).sendMessage(any());
    }

    @Test
    void aConnectionThatEndsRightAwayIsForgotten() {
        var page = createPage();
        var handler = new LobbyWebSocketHandler(lobbyAudiences, taskScheduler);
        when(page.getAttributes())
                .thenReturn(Map.of(LobbyHandshake.ADMISSION, new Admission(lobbyId, mia, Duration.ZERO)));
        when(snapshotService.takeSnapshot(lobbyId)).thenReturn(createSnapshot(mia));
        when(taskScheduler.getClock()).thenReturn(Clock.systemUTC());
        when(taskScheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(invocation -> {
            handler.afterConnectionClosed(page, CloseStatus.NORMAL);
            return null;
        });

        handler.afterConnectionEstablished(page);

        verify(lobbyPresence).addConnection(mia);
        verify(lobbyPresence).removeConnection(mia);
    }
}
