package dev.gamehub.session.gameapi;

import dev.gamehub.session.gameapi.GameApiService.Player;
import dev.gamehub.session.gameapi.GameApiService.SessionDescription;
import dev.gamehub.session.lifecycle.SessionLifecycle;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The calls of the contract {@code v1.openapi.yaml}. The session ID always comes from the instance token, see
 * {@link InstanceTokenFilter}.
 */
@RestController
@RequestMapping(GameApiSecurityConfiguration.BASE_PATH)
class GameApiController {

    private final GameApiService gameApiService;
    private final SessionLifecycle sessionLifecycle;
    private final GameApiRequests gameApiRequests;

    GameApiController(
            GameApiService gameApiService, SessionLifecycle sessionLifecycle, GameApiRequests gameApiRequests) {
        this.gameApiService = gameApiService;
        this.sessionLifecycle = sessionLifecycle;
        this.gameApiRequests = gameApiRequests;
    }

    enum HeartbeatAction {
        CONTINUE,
        /** The session has ended, and the instance will be removed shortly. */
        SHUTDOWN
    }

    record HeartbeatResponse(HeartbeatAction action) {}

    @GetMapping(path = "/session", produces = MediaType.APPLICATION_JSON_VALUE)
    SessionDescription getSession(@AuthenticationPrincipal UUID sessionId) {
        return gameApiService.describeSession(sessionId);
    }

    @PostMapping(path = "/tickets/redeem", produces = MediaType.APPLICATION_JSON_VALUE)
    Player redeemCode(@AuthenticationPrincipal UUID sessionId, HttpServletRequest request) throws IOException {
        return gameApiService.redeemCode(sessionId, gameApiRequests.readOneTimeCode(request));
    }

    @PostMapping(path = "/heartbeat", produces = MediaType.APPLICATION_JSON_VALUE)
    HeartbeatResponse receiveHeartbeat(@AuthenticationPrincipal UUID sessionId) {
        var isActive = sessionLifecycle.recordHeartbeat(sessionId);
        return new HeartbeatResponse(isActive ? HeartbeatAction.CONTINUE : HeartbeatAction.SHUTDOWN);
    }

    /** @param round as text, because the contract also defines the answer to a wrong one */
    @PutMapping("/rounds/{round}")
    void submitRound(@AuthenticationPrincipal UUID sessionId, @PathVariable String round, HttpServletRequest request)
            throws IOException {
        gameApiService.submitRound(
                sessionId, gameApiRequests.parseRoundNumber(round), gameApiRequests.readRoundResult(request));
    }

    @PutMapping("/result")
    void submitResult(@AuthenticationPrincipal UUID sessionId, HttpServletRequest request) throws IOException {
        gameApiService.submitResult(sessionId, gameApiRequests.readResult(request));
    }
}
