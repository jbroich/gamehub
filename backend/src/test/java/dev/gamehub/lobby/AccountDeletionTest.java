package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

/** Whoever deletes their account also disappears from all lobbies. */
class AccountDeletionTest extends LobbyTest {

    private static void deleteAccount(Browser player) {
        assertThat(player.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);
    }

    /** Everything in the schema that could point to a user. */
    private int countReferences(String userId) {
        return jdbc.sql("""
                        select count(*) from (
                            select host_user_id as user_id from lobby.lobby
                            union all select user_id from lobby.lobby_member
                            union all select user_id from lobby.removed_player) as reference
                        where user_id = :userId""")
                .param("userId", UUID.fromString(userId))
                .query(Integer.class)
                .single();
    }

    @Test
    void theLobbyGoesOnWithoutThem() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));

        deleteAccount(mia);

        var remainingLobby = getLobby(jonas, lobby);
        assertThat(getUserIds(remainingLobby)).containsExactly(jonasUserId);
        assertThat(findHostUserId(remainingLobby)).isEqualTo(jonasUserId);
        assertThat(countReferences(getOwnUserId(lobby))).isZero();
    }

    @Test
    void nothingPointsToThemAnymore() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var closedLobby = createLobby(jonas, game);
        leaveLobby(jonas, closedLobby);
        var lobbyThatRemovedThem = createLobby(mia, game);
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobbyThatRemovedThem));
        removeMember(mia, lobbyThatRemovedThem, jonasUserId);
        var ownLobby = createLobby(jonas, game);
        assertThat(countReferences(jonasUserId)).isPositive();

        deleteAccount(jonas);

        assertThat(countReferences(jonasUserId)).isZero();
        assertThat(requestToJoin(mia, getInviteCode(ownLobby), true).getCode()).isEqualTo("INVITE_CODE_INVALID");
    }

    /** More requests than database connections, all of them waiting for the same player. */
    @Test
    void aDeletionDoesNotBlockTheHubWhileThePlayerKeepsJoining() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(8));
        var player = registerPlayer("impatient");
        var requests = new ArrayList<Supplier<Browser.Page>>();
        for (var tab = 0; tab < 14; tab++) requests.add(() -> requestToJoin(player, getInviteCode(lobby), true));
        requests.add(7, () -> player.callApi("DELETE", "/api/v1/me", null));

        var statuses = sendTogether(requests);

        assertThat(statuses).contains(204).isSubsetOf(200, 204, 401, 403);
        assertThat(player.callApi("/api/v1/me").status()).isEqualTo(401);
    }

    /** One device deletes the account while the other one joins a lobby. */
    @Test
    void aDeletionWinsAgainstEverythingThatHappensAtTheSameTime() {
        var game = publishGame(8);
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, game);

        for (var round = 0; round < 6; round++) {
            var player = registerPlayer("leaver");
            var userId = getOwnUserId(createLobby(player, game));

            var statuses = sendTogether(List.of(
                    () -> player.callApi("DELETE", "/api/v1/me", null),
                    () -> requestToJoin(player, getInviteCode(lobby), true)));

            assertThat(statuses).contains(204).doesNotContain(500);
            assertThat(countReferences(userId)).isZero();
        }
        assertThat(getUserIds(getLobby(mia, lobby))).containsExactly(getOwnUserId(lobby));
    }
}
