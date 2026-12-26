package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** What only the host can do. */
class HostTest extends LobbyTest {

    @Test
    void aRemovedPlayerNeverComesBack() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, game);
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));

        assertThat(removeMember(mia, lobby, jonasUserId).status()).isEqualTo(204);

        assertThat(getUserIds(getLobby(mia, lobby))).containsExactly(getOwnUserId(lobby));
        assertThat(findCurrentLobbyId(jonas)).isEmpty();
        assertThat(jonas.callApi(getPath(lobby)).getCode()).isEqualTo("LOBBY_NOT_FOUND");
        var answer = requestToJoin(jonas, getInviteCode(lobby), false);
        assertThat(answer.status()).isEqualTo(403);
        assertThat(answer.getCode()).isEqualTo("REMOVED_FROM_LOBBY");

        var otherLobby = createLobby(jonas, game);
        assertThat(requestToJoin(jonas, getInviteCode(lobby), true).getCode()).isEqualTo("REMOVED_FROM_LOBBY");
        assertThat(findCurrentLobbyId(jonas)).as("other lobbies are open").isEqualTo(getId(otherLobby));
    }

    @Test
    void aHostWhoRemovesThemselvesLeaves() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));

        assertThat(removeMember(mia, lobby, getOwnUserId(lobby)).status()).isEqualTo(204);

        assertThat(findHostUserId(getLobby(jonas, lobby))).isEqualTo(jonasUserId);
        joinLobby(mia, lobby);
    }

    @Test
    void theHostHandsOverToAnotherMember() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));

        assertThat(handOverHost(mia, lobby, jonasUserId).status()).isEqualTo(204);

        var changedLobby = getLobby(mia, lobby);
        assertThat(findHostUserId(changedLobby)).isEqualTo(jonasUserId);
        assertThat(getUserIds(changedLobby)).as("the order stays").containsExactly(getOwnUserId(lobby), jonasUserId);
        assertThat(findOwnMember(changedLobby).path("ready").asBoolean(true))
                .as("no longer ready automatically")
                .isFalse();
        assertThat(handOverHost(mia, lobby, getOwnUserId(lobby)).getCode()).isEqualTo("NOT_THE_HOST");
    }

    @Test
    void onlyMembersCanBeRemovedOrBecomeHost() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var strangerUserId = UUID.randomUUID().toString();

        for (var answer : List.of(
                removeMember(mia, lobby, strangerUserId),
                handOverHost(mia, lobby, strangerUserId),
                mia.callApi("PUT", getPath(lobby) + "/host", "{}"))) {
            assertThat(answer.status()).isEqualTo(404);
            assertThat(answer.getCode()).isEqualTo("MEMBER_NOT_FOUND");
        }
        assertThat(getLobby(mia, lobby)).isEqualTo(lobby);
    }

    @Test
    void anotherGameResetsWhoIsReady() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        joinLobby(jonas, lobby);
        setReady(jonas, lobby, true);
        var otherGame = publishGame(2);

        assertThat(changeGame(mia, lobby, otherGame).status()).isEqualTo(204);

        var changedLobby = getLobby(jonas, lobby);
        assertThat(changedLobby.path("game").path("slug").asString()).isEqualTo(otherGame);
        assertThat(findOwnMember(changedLobby).path("ready").asBoolean(true)).isFalse();
        assertThat(requestToJoin(registerPlayer("lea"), getInviteCode(lobby), false)
                        .getCode())
                .as("the new game decides about the size")
                .isEqualTo("LOBBY_FULL");
    }

    @Test
    void aGameForFewerPlayersIsRefused() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var firstGame = publishGame(3);
        var lobby = createLobby(mia, firstGame);
        joinLobby(jonas, lobby);
        joinLobby(registerPlayer("lea"), lobby);
        setReady(jonas, lobby, true);

        var answer = changeGame(mia, lobby, publishGame(2));

        assertThat(answer.status()).isEqualTo(409);
        assertThat(answer.getCode()).isEqualTo("TOO_MANY_PLAYERS");
        var unchangedLobby = getLobby(jonas, lobby);
        assertThat(unchangedLobby.path("game").path("slug").asString()).isEqualTo(firstGame);
        assertThat(findOwnMember(unchangedLobby).path("ready").asBoolean()).isTrue();
    }

    @Test
    void theGameStaysWhileItIsRunning() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        setInGame(lobby);

        var answer = changeGame(mia, lobby, slug);

        assertThat(answer.status()).isEqualTo(409);
        assertThat(answer.getCode()).isEqualTo("LOBBY_IN_GAME");
    }

    @Test
    void aGameThatCannotBePlayedIsReplaced() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        setGameStatus("DISABLED");

        assertThat(changeGame(mia, lobby, slug).getCode()).isEqualTo("GAME_NOT_FOUND");
        assertThat(changeGame(mia, lobby, publishGame(4)).status()).isEqualTo(204);

        assertThat(getLobby(mia, lobby).path("game").path("playable").asBoolean())
                .isTrue();
    }
}
