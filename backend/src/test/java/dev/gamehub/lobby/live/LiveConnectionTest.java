package dev.gamehub.lobby.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.web.socket.WebSocketSession;

@ExtendWith(OutputCaptureExtension.class)
class LiveConnectionTest {

    private final WebSocketSession webSocketSession = mock(WebSocketSession.class);
    private final LiveConnection connection = new LiveConnection(UUID.randomUUID(), webSocketSession, Runnable::run);

    /** Happens with almost every page that is reloaded, and would hide the real mistakes in the log. */
    @Test
    void aPageThatClosesWhileTheHubSendsIsNoError(CapturedOutput output) throws IOException {
        when(webSocketSession.isOpen()).thenReturn(true, false);
        doThrow(new IllegalStateException("closed")).when(webSocketSession).sendMessage(any());

        connection.sendText("{}");

        assertThat(output).doesNotContain("ERROR");
    }

    @Test
    void aMistakeOfTheHubIsStillReported(CapturedOutput output) throws IOException {
        when(webSocketSession.isOpen()).thenReturn(true);
        doThrow(new IllegalStateException("two messages at once"))
                .when(webSocketSession)
                .sendMessage(any());

        connection.sendText("{}");

        assertThat(output).contains("ERROR", "two messages at once");
    }
}
