package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Lobbies that players find and join without an invite code. */
class PublicLobbyTest extends LobbyTest {

    private Browser mia;
    private Browser jonas;
    private JsonNode lobby;

    @BeforeEach
    void miaWaitsInALobby() {
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
        lobby = createLobby(mia, publishGame(3));
    }

    /** The lobby of this test in the list, because other tests have lobbies as well. */
    private Optional<JsonNode> findInList(Browser player) {
        var answer = player.callApi("/api/v1/lobbies");
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson()
                .valueStream()
                .filter(publicLobby -> getId(publicLobby).equals(getId(lobby)))
                .findFirst();
    }

    private Page requestToJoinPublic(Browser player, boolean leaveCurrentLobby) {
        return player.callApi("POST", getPath(lobby) + "/join", toJson(Map.of("leaveCurrentLobby", leaveCurrentLobby)));
    }

    private Page setVisibleToAll(Browser player, boolean visibleToAll) {
        return player.callApi("PUT", getPath(lobby) + "/visibility", toJson(Map.of("visibleToAll", visibleToAll)));
    }

    @Test
    void everybodyFindsANewLobbyAndCanJoin() {
        assertThat(lobby.path("visibility").asString()).isEqualTo("PUBLIC");
        var found = findInList(jonas).orElseThrow();
        assertThat(found.path("game").path("slug").asString()).isEqualTo(slug);
        assertThat(found.path("game").path("maxPlayers").asInt()).isEqualTo(3);
        assertThat(found.path("members")).hasSize(1);
        assertThat(found.path("members").path(0).path("displayName").asString()).startsWith("mia-");
        assertThat(found.path("members").path(0).path("host").asBoolean()).isTrue();
        assertThat(found.path("yours").asBoolean()).isFalse();
        assertThat(findInList(mia).orElseThrow().path("yours").asBoolean()).isTrue();

        assertThat(requestToJoinPublic(jonas, false).status()).isEqualTo(200);

        assertThat(getUserIds(getLobby(mia, lobby))).hasSize(2);
        assertThat(findInList(jonas).orElseThrow().path("yours").asBoolean()).isTrue();
        assertThat(requestToJoinPublic(jonas, false).status()).as("again").isEqualTo(200);
        assertThat(getUserIds(getLobby(mia, lobby))).hasSize(2);
    }

    /** It would still work after the host made the lobby private. */
    @Test
    void theListDoesNotRevealTheInviteCode() {
        assertThat(jonas.callApi("/api/v1/lobbies").body()).doesNotContain(getInviteCode(lobby));
    }

    @Test
    void aPrivateLobbyOnlyOpensWithTheInviteCode() {
        assertThat(setVisibleToAll(mia, false).status()).isEqualTo(204);

        assertThat(getLobby(mia, lobby).path("visibility").asString()).isEqualTo("PRIVATE");
        assertThat(findInList(jonas)).isEmpty();
        var refusal = requestToJoinPublic(jonas, false);
        assertThat(refusal.status()).isEqualTo(404);
        assertThat(refusal.getCode()).isEqualTo("LOBBY_NOT_PUBLIC");

        joinLobby(jonas, lobby);
        assertThat(setVisibleToAll(mia, true).status()).isEqualTo(204);
        assertThat(findInList(registerPlayer("lea"))).isPresent();
    }

    @Test
    void onlyTheHostDecidesWhoSeesTheLobby() {
        assertThat(setVisibleToAll(jonas, false).getCode()).isEqualTo("LOBBY_NOT_FOUND");
        joinLobby(jonas, lobby);
        assertThat(setVisibleToAll(jonas, false).getCode()).isEqualTo("NOT_THE_HOST");

        assertThat(getLobby(mia, lobby).path("visibility").asString()).isEqualTo("PUBLIC");
    }

    @Test
    void aRemovedPlayerDoesNotSeeTheLobbyAnymore() {
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        removeMember(mia, lobby, jonasUserId);

        assertThat(findInList(jonas)).isEmpty();
        assertThat(requestToJoinPublic(jonas, false).getCode()).isEqualTo("REMOVED_FROM_LOBBY");
        assertThat(findInList(registerPlayer("lea"))).as("everybody else does").isPresent();
    }

    @Test
    void aFullLobbyIsShownButHasNoRoom() {
        joinLobby(jonas, lobby);
        joinLobby(registerPlayer("ben"), lobby);
        var lea = registerPlayer("lea");

        assertThat(findInList(lea).orElseThrow().path("members")).hasSize(3);
        assertThat(requestToJoinPublic(lea, false).getCode()).isEqualTo("LOBBY_FULL");
    }

    @Test
    void joiningAsksBeforeLeavingAnotherLobby() {
        var otherLobby = createLobby(jonas, publishGame(4));
        joinLobby(registerPlayer("lea"), otherLobby);

        assertThat(requestToJoinPublic(jonas, false).getCode()).isEqualTo("ALREADY_IN_LOBBY");
        assertThat(findCurrentLobbyId(jonas)).isEqualTo(getId(otherLobby));

        assertThat(requestToJoinPublic(jonas, true).status()).isEqualTo(200);
        assertThat(findCurrentLobbyId(jonas)).isEqualTo(getId(lobby));
    }

    /** Whoever closes the browser stays a member for a while, but nobody would be there to play with. */
    @Test
    void aLobbyWithoutAnybodyIsNotShown() {
        clock.advance(Duration.ofMinutes(5));
        assertThat(findInList(jonas)).isEmpty();

        setInGame(lobby);
        assertThat(findInList(jonas).orElseThrow().path("status").asString())
                .as("they are in the game")
                .isEqualTo("IN_GAME");
    }

    @Test
    void aClosedLobbyAndADisabledGameAreNotShown() {
        setGameStatus("DISABLED");
        assertThat(findInList(jonas)).isEmpty();
        setGameStatus("ACTIVE");
        assertThat(findInList(jonas)).isPresent();

        leaveLobby(mia, lobby);

        assertThat(findInList(jonas)).isEmpty();
        assertThat(requestToJoinPublic(jonas, false).getCode()).isEqualTo("LOBBY_NOT_PUBLIC");
    }

    @Test
    void theLastFreeSlotIsGivenAwayOnce() {
        joinLobby(jonas, lobby);
        var players = List.of(registerPlayer("ben"), registerPlayer("lea"), registerPlayer("tom"));

        var statuses = sendTogether(players.stream()
                .<Supplier<Page>>map(player -> () -> requestToJoinPublic(player, false))
                .toList());

        assertThat(statuses).containsExactlyInAnyOrder(200, 409, 409);
    }

    @Test
    void visitorsSeeNothing() {
        assertThat(openBrowser().callApi("/api/v1/lobbies").status()).isEqualTo(401);
        assertThat(jonas.callApi("POST", "/api/v1/lobbies/" + UUID.randomUUID() + "/join", "{}")
                        .getCode())
                .isEqualTo("LOBBY_NOT_PUBLIC");
    }
}
