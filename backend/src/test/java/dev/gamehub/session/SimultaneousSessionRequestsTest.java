package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import tools.jackson.databind.JsonNode;

/** Several requests that arrive at the same moment. Every round could go either way, but never half. */
@Timeout(120)
class SimultaneousSessionRequestsTest extends SessionTest {

    private static final int ROUNDS = 8;

    private static Page deleteAccount(Browser player) {
        return player.callApi("DELETE", "/api/v1/me", null);
    }

    private int count(String table, String condition, String value) {
        return jdbc.sql("select count(*) from session." + table + " where " + condition + " = :value")
                .param("value", UUID.fromString(value))
                .query(Integer.class)
                .single();
    }

    /** Whoever was in the lobby before is in it again and ready. */
    private static void getReady(JsonNode lobby, Browser... players) {
        for (var player : players) {
            assertThat(setReady(player, lobby, true).status()).isEqualTo(204);
        }
    }

    @Test
    void severalStartsLeadToOneSession() {
        var lobby = createReadyLobby(mia, jonas);

        for (var round = 1; round <= ROUNDS; round++) {
            getReady(lobby, jonas);

            var statuses = mia.callInParallel(5, () -> requestStart(mia, lobby));

            assertThat(statuses).containsOnly(202);
            assertThat(count("game_session", "lobby_id", getId(lobby))).isEqualTo(round);
            requestCancel(mia, getId(getSession(mia, lobby)));
        }
    }

    /** Otherwise, players would end up in the game of somebody else. */
    @Test
    void sessionsThatStartTogetherHaveDifferentAddresses() {
        var game = publishGame(8);
        var hosts = Stream.of("lea", "tom", "ben").map(this::registerPlayer).toList();
        var guests = Stream.of("ida", "max", "eva").map(this::registerPlayer).toList();
        var lobbies = hosts.stream()
                .map(host -> requestLobby(host, game, true).parseJson())
                .toList();
        for (var index = 0; index < guests.size(); index++) joinLobby(guests.get(index), lobbies.get(index));

        for (var round = 0; round < ROUNDS; round++) {
            for (var index = 0; index < guests.size(); index++) getReady(lobbies.get(index), guests.get(index));

            var statuses = sendTogether(IntStream.range(0, hosts.size())
                    .<Supplier<Page>>mapToObj(index -> () -> requestStart(hosts.get(index), lobbies.get(index)))
                    .toList());

            assertThat(statuses).containsOnly(202);
            assertThat(findTakenAddressNames(game))
                    .as("the lowest numbers, because players know these addresses already")
                    .containsExactlyInAnyOrder(game, game + "--2", game + "--3");
            for (var index = 0; index < hosts.size(); index++) {
                requestCancel(hosts.get(index), getId(getSession(hosts.get(index), lobbies.get(index))));
            }
            // Nothing cleans up here, because there are no instances.
            jdbc.sql("""
                            update session.game_session set resources_released_at = ended_at
                            where address_name like :names""").param("names", game + "%").update();
        }
    }

    private List<String> findTakenAddressNames(String game) {
        return jdbc.sql("""
                        select address_name from session.game_session
                        where address_name like :names and resources_released_at is null""").param("names", game + "%").query(String.class).list();
    }

    @Test
    void aCodeThatIsRedeemedSeveralTimesWorksOnce() {
        var sessionId = startRunningGame();
        var instance = connectInstance(sessionId);

        for (var round = 0; round < ROUNDS; round++) {
            var code = requestCode(jonas, sessionId);

            var statuses = mia.callInParallel(6, () -> instance.redeem(code));

            assertThat(statuses).containsOnlyOnce(200).containsOnly(200, 422);
        }
    }

    @Test
    void eitherTheResultOrTheCancellationCounts() {
        var lobby = createReadyLobby(mia, jonas);

        for (var round = 0; round < ROUNDS; round++) {
            getReady(lobby, jonas);
            var sessionId = startRunningGame(mia, lobby);
            var instance = connectInstance(sessionId);
            var result = createResult(instance);

            var statuses = sendTogether(List.of(
                    () -> instance.submitResult(result),
                    () -> requestCancel(mia, sessionId),
                    () -> instance.submitResult(result)));

            var session = getSession(mia, lobby);
            if (session.path("status").asString().equals("COMPLETED")) {
                assertThat(statuses).containsExactlyInAnyOrder(200, 200, 204);
                assertThat(session.path("results")).hasSize(2);
            } else {
                assertThat(session.path("status").asString()).isEqualTo("ABORTED");
                assertThat(statuses).containsExactlyInAnyOrder(409, 409, 204);
                assertThat(session.path("results")).isEmpty();
            }
            assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
        }
    }

    /** Either the player was faster, or the code does not work anymore. A second one never exists. */
    @Test
    void whoeverIsRemovedDoesNotSlipIntoTheGame() {
        var game = publishGame(8);
        for (var round = 0; round < ROUNDS; round++) {
            var lobby = requestLobby(mia, game, true).parseJson();
            var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
            getReady(lobby, jonas);
            var sessionId = startRunningGame(mia, lobby);
            var instance = connectInstance(sessionId);
            var code = requestCode(jonas, sessionId);

            var statuses = sendTogether(List.of(
                    () -> removeMember(mia, lobby, jonasUserId),
                    () -> instance.redeem(code),
                    () -> requestEntry(jonas, sessionId)));

            assertThat(statuses).contains(204).isSubsetOf(200, 204, 403, 422);
            assertThat(count("join_ticket", "session_id", sessionId))
                    .as("no code is left")
                    .isZero();
            assertThat(requestEntry(jonas, sessionId).getCode()).isEqualTo("REMOVED_FROM_LOBBY");
            requestCancel(mia, sessionId);
        }
    }

    /**
     * The session may begin in the moment between looking for it and locking the lobby. Whoever removes a player would
     * then hold the lobby and wait for the session, while somebody else holds the session and waits for the lobby.
     */
    @Test
    void whoeverIsRemovedDuringTheStartHasNoAccess() {
        var game = publishGame(8);
        var lea = registerPlayer("lea");
        for (var round = 0; round < ROUNDS; round++) {
            var lobby = requestLobby(mia, game, true).parseJson();
            var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
            requestToJoin(lea, getInviteCode(lobby), true);
            getReady(lobby, jonas, lea);

            var statuses = sendTogether(List.of(
                    () -> removeMember(mia, lobby, jonasUserId),
                    () -> requestStart(mia, lobby),
                    () -> markRunningAsSoonAsPossible(lobby)));

            assertThat(statuses).containsExactlyInAnyOrder(204, 202, 200);
            var sessionId = getId(getSession(mia, lobby));
            assertThat(requestEntry(jonas, sessionId).status()).isIn(403, 404);
            requestCancel(mia, sessionId);
        }
    }

    /** Like an instance that gets ready at once. */
    private Page markRunningAsSoonAsPossible(JsonNode lobby) {
        var sessionId = await().pollDelay(Duration.ZERO)
                .pollInterval(Duration.ofMillis(1))
                .until(
                        () -> jdbc.sql("select id from session.game_session where lobby_id = :lobbyId")
                                .param("lobbyId", UUID.fromString(getId(lobby)))
                                .query(UUID.class)
                                .optional(),
                        Optional::isPresent);
        markRunning(sessionId.orElseThrow().toString());
        return new Page(null, 200, "", null);
    }

    @Test
    void whoeverJoinsDuringTheStartPlaysOnlyIfTheyJoinedBeforeIt() {
        var game = publishGame(8);
        var lea = registerPlayer("lea");
        for (var round = 0; round < ROUNDS; round++) {
            var lobby = requestLobby(mia, game, true).parseJson();
            requestToJoin(jonas, getInviteCode(lobby), true);
            getReady(lobby, jonas);

            // The join response describes the lobby under lock, before a competing start can change it.
            var statusAtJoin = new AtomicReference<String>();
            var statuses = sendTogether(List.of(
                    () -> {
                        var answer = requestToJoin(lea, getInviteCode(lobby), true);
                        statusAtJoin.set(answer.parseJson().path("status").asString());
                        return answer;
                    },
                    () -> requestStart(mia, lobby),
                    // Is in the lobby already, but takes the same locks as a real join.
                    () -> requestToJoin(jonas, getInviteCode(lobby), true)));

            assertThat(statuses).containsExactlyInAnyOrder(200, 200, 202);
            assertThat(statusAtJoin.get()).isIn("OPEN", "IN_GAME");
            var joinedBeforeStart = "OPEN".equals(statusAtJoin.get());
            var members = getLobby(mia, lobby).path("members");
            assertThat(members.valueStream()
                            .map(member -> member.path("participation").asString()))
                    .containsExactly("NOT_ENTERED", "NOT_ENTERED", joinedBeforeStart ? "NOT_ENTERED" : "NONE");
            var sessionId = getId(getSession(mia, lobby));
            assertThat(count("session_participant", "session_id", sessionId)).isEqualTo(joinedBeforeStart ? 3 : 2);
            requestCancel(mia, sessionId);
        }
    }

    /** The result writes the participants, and the deletion takes their name away. Neither may undo the other. */
    @Test
    void aDeletedAccountDoesNotComeBackWithTheResult() {
        var game = publishGame(8);
        for (var round = 0; round < ROUNDS; round++) {
            var leaver = registerPlayer("leaver");
            var lobby = requestLobby(mia, game, true).parseJson();
            var leaverUserId = getOwnUserId(joinLobby(leaver, lobby));
            getReady(lobby, leaver);
            var sessionId = startRunningGame(mia, lobby);
            var instance = connectInstance(sessionId);
            var result = createResult(instance);

            var statuses = sendTogether(List.of(() -> deleteAccount(leaver), () -> instance.submitResult(result)));

            assertThat(statuses).containsExactlyInAnyOrder(204, 200);
            assertThat(count("session_participant", "user_id", leaverUserId)).isZero();
            var session = getSession(mia, lobby);
            assertThat(session.path("status").asString()).isEqualTo("COMPLETED");
            assertThat(session.path("results").path(1).path("placement").asInt())
                    .isEqualTo(2);
            assertThat(session.path("results").path(1).has("displayName")).isFalse();
        }
    }

    @Test
    void aDeletedAccountDoesNotGetIntoANewSession() {
        var game = publishGame(8);
        for (var round = 0; round < ROUNDS; round++) {
            var leaver = registerPlayer("leaver");
            var lobby = requestLobby(mia, game, true).parseJson();
            requestToJoin(jonas, getInviteCode(lobby), true);
            var leaverUserId = getOwnUserId(joinLobby(leaver, lobby));
            getReady(lobby, jonas, leaver);

            var statuses = sendTogether(List.of(() -> deleteAccount(leaver), () -> requestStart(mia, lobby)));

            assertThat(statuses).containsExactlyInAnyOrder(204, 202);
            assertThat(count("session_participant", "user_id", leaverUserId)).isZero();
            requestCancel(mia, getId(getSession(mia, lobby)));
        }
    }

    /** Everything that takes several locks. If the order differed anywhere, two of them would wait forever. */
    @Test
    void nothingBlocksEachOther() {
        var game = publishGame(8);
        approveVersionWithLateJoin("2.0.0", 8);
        var tom = registerPlayer("tom");
        for (var round = 0; round < ROUNDS; round++) {
            var leaver = registerPlayer("leaver");
            var lea = registerPlayer("lea");
            var lobby = requestLobby(mia, game, true).parseJson();
            var jonasUserId = getOwnUserId(
                    requestToJoin(jonas, getInviteCode(lobby), true).parseJson());
            joinLobby(leaver, lobby);
            getReady(lobby, jonas, leaver);
            var sessionId = startRunningGame(mia, lobby);
            var instance = connectInstance(sessionId);
            var code = requestCode(leaver, sessionId);
            requestToJoin(tom, getInviteCode(lobby), true);
            var requests = Stream.<Supplier<Page>>of(
                            () -> tom.callApi("POST", getPath(lobby) + "/join-game", null),
                            () -> requestStart(mia, lobby),
                            () -> requestCancel(mia, sessionId),
                            () -> removeMember(mia, lobby, jonasUserId),
                            () -> deleteAccount(leaver),
                            () -> requestToJoin(lea, getInviteCode(lobby), true),
                            () -> instance.redeem(code),
                            instance::sendHeartbeat,
                            () -> instance.submitResult("{\"outcome\": \"ABORTED\", \"reason\": \"Enough\"}"))
                    .toList();

            assertThat(sendTogether(requests)).allMatch(status -> status < 500);

            if (getLobby(mia, lobby).path("status").asString().equals("IN_GAME")) {
                requestCancel(mia, getId(getSession(mia, lobby)));
            }
            assertThat(getLobby(mia, lobby).path("status").asString()).isEqualTo("OPEN");
        }
    }
}
