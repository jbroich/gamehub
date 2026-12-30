package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Players who come into the lobby after the start and still want to play, see ADR 035. */
class LateJoinTest extends SessionTest {

    private static final int MAX_PLAYERS = 3;

    private Browser lea;
    private JsonNode lobby;
    private String sessionId;
    private GameInstance instance;

    @BeforeEach
    void miaAndJonasPlay() {
        lea = registerPlayer("lea");
        start(true);
    }

    private void start(boolean lateJoin) {
        publishGame(MAX_PLAYERS);
        if (lateJoin) approveVersionWithLateJoin("2.0.0", MAX_PLAYERS);
        lobby = requestLobby(mia, slug, true).parseJson();
        requestToJoin(jonas, getInviteCode(lobby), true);
        sessionId = startRunningGame(mia, lobby);
        instance = connectInstance(sessionId);
    }

    private Page requestToJoinGame(Browser player) {
        return player.callApi("POST", getPath(lobby) + "/join-game", null);
    }

    private void joinGame(Browser player) {
        var answer = requestToJoinGame(player);
        assertThat(answer.status()).as(answer.body()).isEqualTo(204);
    }

    private void assertRefused(Browser player, int status, String code) {
        var answer = requestToJoinGame(player);
        assertThat(answer.status()).as(answer.body()).isEqualTo(status);
        assertThat(answer.getCode()).isEqualTo(code);
    }

    private String findParticipation(Browser player) {
        return findOwnMember(getLobby(player, lobby)).path("participation").asString();
    }

    private List<String> findPlayerNames() {
        return instance.getSession()
                .parseJson()
                .path("players")
                .valueStream()
                .map(player -> player.path("displayName").asString().split("-")[0])
                .sorted()
                .toList();
    }

    private String createPlacement(String playerId, int placement) {
        return "{\"playerId\": \"%s\", \"placement\": %d}".formatted(playerId, placement);
    }

    private String createResultWith(String... furtherPlacements) {
        var placements = String.join(
                ",",
                createPlacement(instance.findHostPlayerId(), 1),
                createPlacement(findPlayerId("jonas"), 2),
                String.join(",", furtherPlacements));
        return "{\"outcome\": \"COMPLETED\", \"players\": [" + placements.replaceAll(",$", "") + "]}";
    }

    private String findPlayerId(String name) {
        return instance.getSession()
                .parseJson()
                .path("players")
                .valueStream()
                .filter(player -> player.path("displayName").asString().startsWith(name + "-"))
                .map(player -> player.path("playerId").asString())
                .findFirst()
                .orElseThrow();
    }

    @Test
    void whoeverJoinsTheLobbyLaterCanStillJoinTheGame() {
        joinLobby(lea, lobby);
        assertThat(findParticipation(lea)).isEqualTo("NONE");
        assertThat(getSession(lea, lobby).path("joinable").asBoolean()).isTrue();
        assertThat(requestEntry(lea, sessionId).getCode())
                .as("not before they say so")
                .isEqualTo("SESSION_NOT_FOUND");

        joinGame(lea);

        assertThat(findParticipation(lea)).isEqualTo("NOT_ENTERED");
        var leaInGame = instance.redeem(requestCode(lea, sessionId));
        assertThat(leaInGame.status()).isEqualTo(200);
        assertThat(leaInGame.parseJson().path("displayName").asString()).startsWith("lea-");
        assertThat(leaInGame.parseJson().path("host").asBoolean(true)).isFalse();
        assertThat(findParticipation(lea)).isEqualTo("ENTERED");
    }

    @Test
    void theGameLearnsAboutThemOnceTheyEnter() {
        joinLobby(lea, lobby);
        joinGame(lea);
        assertThat(findPlayerNames()).containsExactly("jonas", "mia");

        instance.redeem(requestCode(lea, sessionId));

        assertThat(findPlayerNames()).containsExactly("jonas", "lea", "mia");
    }

    @Test
    void joiningAgainChangesNothing() {
        joinLobby(lea, lobby);
        joinGame(lea);
        var playerId = instance.redeem(requestCode(lea, sessionId)).parseJson().path("playerId");

        joinGame(lea);
        joinGame(jonas);

        assertThat(instance.redeem(requestCode(lea, sessionId)).parseJson().path("playerId"))
                .isEqualTo(playerId);
        assertThat(findPlayerNames()).containsExactly("jonas", "lea", "mia");
    }

    @Test
    void theyCanJoinWhileTheGameIsStillStarting() {
        requestCancel(mia, sessionId);
        setReady(jonas, lobby, true);
        sessionId = startGame(mia, lobby);
        joinLobby(lea, lobby);

        joinGame(lea);

        markRunning(sessionId);
        instance = connectInstance(sessionId);
        assertThat(instance.redeem(requestCode(lea, sessionId)).status()).isEqualTo(200);
    }

    @Test
    void theyAppearInTheResult() {
        joinLobby(lea, lobby);
        joinGame(lea);
        instance.redeem(requestCode(lea, sessionId));
        var result = createResultWith(createPlacement(findPlayerId("lea"), 3));

        assertThat(instance.submitResult(result).status()).isEqualTo(200);
        assertThat(instance.submitResult(result).status()).as("again").isEqualTo(200);

        assertThat(getSession(lea, lobby).path("results")).hasSize(3);
        assertThat(getSession(lea, lobby).path("joinable").asBoolean(true)).isFalse();
    }

    /** They may enter while the game is submitting its result. That must never cost the others theirs. */
    @Test
    void aResultWithoutThemCountsAsWell() {
        joinLobby(lea, lobby);
        joinGame(lea);
        instance.redeem(requestCode(lea, sessionId));
        var result = createResultWith();

        assertThat(instance.submitResult(result).status()).isEqualTo(200);
        assertThat(instance.submitResult(result).status()).as("again").isEqualTo(200);

        assertThat(getSession(lea, lobby).path("results")).hasSize(2);
        assertThat(getLobby(lea, lobby).path("status").asString()).isEqualTo("OPEN");
    }

    @Test
    void whoeverWasThereFromTheStartStillHasToBeInTheResult() {
        joinLobby(lea, lobby);
        joinGame(lea);
        instance.redeem(requestCode(lea, sessionId));
        var result = "{\"outcome\": \"COMPLETED\", \"players\": ["
                + createPlacement(instance.findHostPlayerId(), 1) + ","
                + createPlacement(findPlayerId("lea"), 2) + "]}";

        assertThat(instance.submitResult(result).getCode()).isEqualTo("RESULT_INVALID");
    }

    @Test
    void theyTakePartInTheNextRound() {
        joinLobby(lea, lobby);
        joinGame(lea);
        var leaId = instance.redeem(requestCode(lea, sessionId))
                .parseJson()
                .path("playerId")
                .asString();

        var answer = instance.submitRound(
                1, createPlacement(leaId, 1) + "," + createPlacement(instance.findHostPlayerId(), 2));

        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        assertThat(getSession(lea, lobby)
                        .path("results")
                        .path(0)
                        .path("displayName")
                        .asString())
                .startsWith("lea-");
    }

    @Test
    void gamesHaveToAllowIt() {
        requestCancel(mia, sessionId);
        start(false);
        requestToJoin(lea, getInviteCode(lobby), true);

        assertThat(getSession(lea, lobby).path("joinable").asBoolean(true)).isFalse();
        assertRefused(lea, 409, "LATE_JOIN_NOT_SUPPORTED");
        assertThat(findPlayerNames()).containsExactly("jonas", "mia");
    }

    /** Whoever left the lobby stays in the result, so their place is not free. */
    @Test
    void thereIsNoMoreRoomThanTheGameAllows() {
        joinLobby(lea, lobby);
        joinGame(lea);
        lea.callApi("DELETE", getPath(lobby) + "/members/me", null);
        var tom = registerPlayer("tom");
        joinLobby(tom, lobby);

        assertThat(getSession(tom, lobby).path("joinable").asBoolean(true)).isFalse();
        assertRefused(tom, 409, "SESSION_FULL");
    }

    @Test
    void whoeverComesBackIntoTheLobbyKeepsTheirPlace() {
        joinLobby(lea, lobby);
        joinGame(lea);
        lea.callApi("DELETE", getPath(lobby) + "/members/me", null);

        joinLobby(lea, lobby);

        assertThat(findParticipation(lea)).isEqualTo("NOT_ENTERED");
        assertThat(instance.redeem(requestCode(lea, sessionId)).status()).isEqualTo(200);
    }

    @Test
    void nobodyJoinsFromOutsideOfTheLobby() {
        assertRefused(lea, 404, "LOBBY_NOT_FOUND");
    }

    @Test
    void whoeverTheHostRemovesIsOut() {
        var leaUserId = getOwnUserId(joinLobby(lea, lobby));
        joinGame(lea);
        var code = requestCode(lea, sessionId);

        removeMember(mia, lobby, leaUserId);

        assertRefused(lea, 404, "LOBBY_NOT_FOUND");
        assertThat(instance.redeem(code).getCode()).isEqualTo("TICKET_INVALID");
        assertThat(requestEntry(lea, sessionId).getCode()).isEqualTo("REMOVED_FROM_LOBBY");
    }

    @Test
    void withoutAGameThereIsNothingToJoin() {
        requestCancel(mia, sessionId);
        joinLobby(lea, lobby);

        assertRefused(lea, 409, "SESSION_NOT_RUNNING");
    }

    /** One place is left. Whoever gets it, it is never two. */
    @Test
    void theLastPlaceGoesToOnePlayer() {
        // The lobby has more room than the session, because the next version allows more players.
        approveVersionWithLateJoin("3.0.0", 8);
        var tom = registerPlayer("tom");
        joinLobby(lea, lobby);
        joinLobby(tom, lobby);

        var statuses = sendTogether(List.of(
                () -> requestToJoinGame(lea),
                () -> requestToJoinGame(tom),
                () -> requestToJoinGame(lea),
                () -> requestToJoinGame(tom)));

        assertThat(statuses).containsExactlyInAnyOrder(204, 204, 409, 409);
        assertThat(jdbc.sql("select count(*) from session.session_participant where session_id = :sessionId")
                        .param("sessionId", UUID.fromString(sessionId))
                        .query(Integer.class)
                        .single())
                .isEqualTo(MAX_PLAYERS);
    }
}
