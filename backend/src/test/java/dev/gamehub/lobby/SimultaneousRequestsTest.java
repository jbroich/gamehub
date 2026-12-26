package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/** Several requests that arrive at the same moment. */
class SimultaneousRequestsTest extends LobbyTest {

    private List<Browser> registerPlayers(int count) {
        return IntStream.range(0, count)
                .mapToObj(number -> registerPlayer("player" + number))
                .toList();
    }

    private static Supplier<Page> prepareJoin(Browser player, String inviteCode) {
        return () -> requestToJoin(player, inviteCode, true);
    }

    @Test
    void theLastFreeSlotIsGivenAwayOnce() {
        var game = publishGame(2);
        var mia = registerPlayer("mia");
        var players = registerPlayers(6);

        for (var round = 0; round < 5; round++) {
            var lobby = requestLobby(mia, game, true).parseJson();
            var statuses = sendTogether(players.stream()
                    .map(player -> prepareJoin(player, getInviteCode(lobby)))
                    .toList());

            assertThat(statuses).containsOnlyOnce(200).containsOnly(200, 409);
            assertThat(getUserIds(getLobby(mia, lobby))).hasSize(2);
        }
    }

    @Test
    void twoDevicesOfOnePlayerCreateOneLobby() {
        var game = publishGame(4);
        for (var player : registerPlayers(5)) {
            var statuses = player.callInParallel(4, () -> requestLobby(player, game, false));

            assertThat(statuses).containsOnlyOnce(201).containsOnly(201, 409);
            assertThat(countLobbiesWithOnly(player)).isEqualTo(1);
        }
    }

    @Test
    void ofSeveralConfirmedCreationsOnlyTheLastLobbyRemains() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");

        var statuses = mia.callInParallel(4, () -> requestLobby(mia, game, true));

        assertThat(statuses).containsOnly(201);
        assertThat(countLobbiesWithOnly(mia)).isEqualTo(1);
    }

    /** Open lobbies with this player as the host, which the interface could only show one by one. */
    private int countLobbiesWithOnly(Browser player) {
        var userId = getOwnUserId(player.callApi("/api/v1/me/lobby").parseJson());
        return jdbc.sql("select count(*) from lobby.lobby where host_user_id = :userId and status = 'OPEN'")
                .param("userId", UUID.fromString(userId))
                .query(Integer.class)
                .single();
    }

    @Test
    void twoDevicesOfOnePlayerJoinOneLobby() {
        var game = publishGame(8);
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var firstLobby = createLobby(mia, game);
        var secondLobby = createLobby(jonas, game);

        for (var player : registerPlayers(5)) {
            var statuses = sendTogether(List.of(
                    () -> requestToJoin(player, getInviteCode(firstLobby), false),
                    () -> requestToJoin(player, getInviteCode(secondLobby), false)));

            assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        }
        var firstMembers = getUserIds(getLobby(mia, firstLobby));
        var secondMembers = getUserIds(getLobby(jonas, secondLobby));
        assertThat(firstMembers).doesNotContainAnyElementsOf(secondMembers);
        assertThat(firstMembers.size() + secondMembers.size()).isEqualTo(7);
    }

    /** Each switch changes both lobbies. If they were locked in a different order, both would wait forever. */
    @Test
    @Timeout(60)
    void switchesInOppositeDirectionsDoNotBlockEachOther() {
        var game = publishGame(8);
        var hosts = registerPlayers(2);
        var firstLobby = createLobby(hosts.getFirst(), game);
        var secondLobby = createLobby(hosts.getLast(), game);
        var players = registerPlayers(6);
        for (var index = 0; index < players.size(); index++) {
            joinLobby(players.get(index), index % 2 == 0 ? firstLobby : secondLobby);
        }

        for (var round = 1; round <= 10; round++) {
            var currentRound = round;
            var statuses = sendTogether(IntStream.range(0, players.size())
                    .mapToObj(index -> prepareJoin(
                            players.get(index),
                            getInviteCode((index + currentRound) % 2 == 0 ? firstLobby : secondLobby)))
                    .toList());
            assertThat(statuses).containsOnly(200);
        }

        assertThat(getUserIds(getLobby(hosts.getFirst(), firstLobby))).hasSize(4);
        assertThat(getUserIds(getLobby(hosts.getLast(), secondLobby))).hasSize(4);
    }

    @Test
    void aLobbyThatEveryoneLeavesAtOnceIsClosed() {
        var game = publishGame(4);
        var players = registerPlayers(4);
        for (var round = 0; round < 5; round++) {
            var lobby = createLobby(players.getFirst(), game);
            players.stream().skip(1).forEach(player -> joinLobby(player, lobby));

            var statuses = sendTogether(players.stream()
                    .<Supplier<Page>>map(player -> () -> leaveLobby(player, lobby))
                    .toList());

            assertThat(statuses).containsOnly(204);
            assertThat(requestToJoin(players.getFirst(), getInviteCode(lobby), false)
                            .getCode())
                    .isEqualTo("INVITE_CODE_INVALID");
        }
    }
}
