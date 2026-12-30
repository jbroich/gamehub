package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

class MembershipTest extends LobbyTest {

    @Test
    void theHostCanChoosePrivacyBeforeTheLobbyIsVisible() {
        var game = publishGame(4);
        var host = registerPlayer("mia");
        var answer = host.callApi(
                "POST", "/api/v1/lobbies", toJson(java.util.Map.of("gameSlug", game, "privateLobby", true)));
        assertThat(answer.status()).isEqualTo(201);
        var lobby = answer.parseJson();
        assertThat(lobby.path("visibility").asString()).isEqualTo("PRIVATE");
        assertThat(getLobby(host, lobby).path("visibility").asString()).isEqualTo("PRIVATE");
    }

    @Test
    void whoeverCreatesALobbyIsItsHost() {
        var game = publishGame(4);

        var lobby = createLobby(registerPlayer("mia"), game);

        assertThat(getInviteCode(lobby)).matches("[A-HJKMNP-Z2-9]{8}");
        assertThat(lobby.path("status").asString()).isEqualTo("OPEN");
        assertThat(lobby.path("game").path("slug").asString()).isEqualTo(game);
        assertThat(lobby.path("game").path("name").asString()).isEqualTo("Test Game 1.0.0");
        assertThat(lobby.path("game").path("minPlayers").asInt()).isEqualTo(2);
        assertThat(lobby.path("game").path("maxPlayers").asInt()).isEqualTo(4);
        assertThat(lobby.path("game").path("hasImage").asBoolean(true)).isFalse();
        assertThat(lobby.path("game").path("playable").asBoolean()).isTrue();
        assertThat(lobby.path("members")).hasSize(1);
        var creator = lobby.path("members").path(0);
        assertThat(creator.path("displayName").asString()).startsWith("mia-");
        assertThat(creator.path("host").asBoolean()).isTrue();
        assertThat(creator.path("ready").asBoolean())
                .as("a host is always ready")
                .isTrue();
        assertThat(creator.path("you").asBoolean()).isTrue();
    }

    @Test
    void playersJoinWithTheInviteCodeHoweverTheyTypeIt() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));

        var answer = requestToJoin(jonas, "  " + getInviteCode(lobby).toLowerCase() + " ", false);

        assertThat(answer.status()).isEqualTo(200);
        var joinedLobby = answer.parseJson();
        assertThat(getUserIds(joinedLobby))
                .as("in the order they joined")
                .containsExactly(getOwnUserId(lobby), getOwnUserId(joinedLobby));
        assertThat(findOwnMember(joinedLobby).path("displayName").asString()).startsWith("jonas-");
        assertThat(findOwnMember(joinedLobby).path("ready").asBoolean()).isTrue();
        assertThat(findHostUserId(joinedLobby)).isEqualTo(getOwnUserId(lobby));
        assertThat(getUserIds(getLobby(mia, lobby))).isEqualTo(getUserIds(joinedLobby));
        assertThat(findCurrentLobbyId(jonas)).isEqualTo(getId(lobby));
    }

    @Test
    void joiningTheOwnLobbyAgainChangesNothing() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(2));
        joinLobby(registerPlayer("jonas"), lobby);
        var lobbyBefore = getLobby(mia, lobby);

        assertThat(requestToJoin(mia, getInviteCode(lobby), false).parseJson()).isEqualTo(lobbyBefore);
        assertThat(requestToJoin(mia, getInviteCode(lobby), true).parseJson()).isEqualTo(lobbyBefore);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "ABCDEFGH", "ABC", "ABCDEFGHJ", "ABCD\u0000FGH", "0OIL1!?%"})
    void anUnknownInviteCodeLeadsNowhere(String inviteCode) {
        var answer = requestToJoin(registerPlayer("jonas"), inviteCode, false);

        assertThat(answer.status()).isEqualTo(404);
        assertThat(answer.getCode()).isEqualTo("INVITE_CODE_INVALID");
    }

    @Test
    void aRequestMayLeaveOutWhatIsOptionalButNothingElse() {
        var mia = registerPlayer("mia");
        var game = publishGame(4);

        assertThat(mia.callApi("POST", "/api/v1/lobbies", "{}").getCode()).isEqualTo("GAME_NOT_FOUND");
        assertThat(mia.callApi("POST", "/api/v1/lobbies/join", "{}").getCode()).isEqualTo("INVITE_CODE_INVALID");

        var lobby = mia.callApi("POST", "/api/v1/lobbies", "{\"gameSlug\":\"" + game + "\"}")
                .parseJson();
        assertThat(findCurrentLobbyId(mia)).isEqualTo(getId(lobby));
        assertThat(mia.callApi("PUT", getPath(lobby) + "/members/me/ready", "{}")
                        .getCode())
                .isEqualTo("REQUEST_INVALID");
    }

    @Test
    void aFullLobbyTakesNobodyElse() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(2));
        joinLobby(registerPlayer("jonas"), lobby);
        var lea = registerPlayer("lea");

        var answer = requestToJoin(lea, getInviteCode(lobby), false);

        assertThat(answer.status()).isEqualTo(409);
        assertThat(answer.getCode()).isEqualTo("LOBBY_FULL");
        assertThat(findCurrentLobbyId(lea)).isEmpty();
    }

    @Test
    void aLobbyNeedsAGameThatCanBePlayed() {
        var mia = registerPlayer("mia");
        createGame();
        var unapprovedGame = slug;
        publishGame(4);
        setGameStatus("DISABLED");

        for (var game : List.of(unapprovedGame, slug, "unknown-game", "", "a\u0000b")) {
            var answer = requestLobby(mia, game, false);
            assertThat(answer.status()).as(game).isEqualTo(404);
            assertThat(answer.getCode()).isEqualTo("GAME_NOT_FOUND");
        }
        assertThat(findCurrentLobbyId(mia)).isEmpty();
    }

    @Test
    void whoeverIsInALobbyIsAskedBeforeASwitch() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var createdLobby = createLobby(mia, game);
        joinLobby(registerPlayer("lea"), createdLobby);
        var currentLobby = getLobby(mia, createdLobby);
        var otherLobby = createLobby(registerPlayer("jonas"), game);

        for (var answer :
                List.of(requestLobby(mia, game, false), requestToJoin(mia, getInviteCode(otherLobby), false))) {
            assertThat(answer.status()).isEqualTo(409);
            assertThat(answer.getCode()).isEqualTo("ALREADY_IN_LOBBY");
        }
        assertThat(getLobby(mia, currentLobby)).isEqualTo(currentLobby);
    }

    @Test
    void nobodyIsAskedAboutALobbyWhereTheyAreAlone() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var forgottenLobby = createLobby(mia, game);
        var otherLobby = createLobby(registerPlayer("jonas"), game);
        assertThat(requestToJoin(mia, getInviteCode(otherLobby), false).getCode())
                .as("nobody forgets a lobby that quickly")
                .isEqualTo("ALREADY_IN_LOBBY");
        clock.advance(Duration.ofMinutes(5));

        assertThat(requestToJoin(mia, getInviteCode(otherLobby), false).status())
                .isEqualTo(200);

        assertThat(findCurrentLobbyId(mia)).isEqualTo(getId(otherLobby));
        assertThat(requestToJoin(registerPlayer("ben"), getInviteCode(forgottenLobby), false)
                        .getCode())
                .as("nobody was left there")
                .isEqualTo("INVITE_CODE_INVALID");
    }

    @Test
    void nobodyIsAskedAboutALobbyThatEverybodyElseForgotToo() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var lea = registerPlayer("lea");
        var forgottenLobby = createLobby(mia, game);
        joinLobby(lea, forgottenLobby);
        clock.advance(Duration.ofMinutes(5));

        var newLobby = requestLobby(mia, game, false);

        assertThat(newLobby.status()).isEqualTo(201);
        assertThat(findCurrentLobbyId(mia)).isEqualTo(getId(newLobby.parseJson()));
        assertThat(findCurrentLobbyId(lea)).as("she never left").isEqualTo(getId(forgottenLobby));
    }

    /** The members have the game open then and not the lobby. */
    @Test
    void whoeverIsInAGameIsAlwaysAsked() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var currentLobby = createLobby(mia, game);
        setInGame(currentLobby);
        clock.advance(Duration.ofMinutes(5));

        assertThat(requestLobby(mia, game, false).getCode()).isEqualTo("ALREADY_IN_LOBBY");
        assertThat(findCurrentLobbyId(mia)).isEqualTo(getId(currentLobby));
    }

    @Test
    void aConfirmedSwitchLeavesTheOldLobby() {
        var game = publishGame(4);
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var firstLobby = createLobby(mia, game);
        var secondLobby = createLobby(jonas, game);

        assertThat(requestToJoin(mia, getInviteCode(secondLobby), true).status())
                .isEqualTo(200);
        assertThat(findCurrentLobbyId(mia)).isEqualTo(getId(secondLobby));
        assertThat(requestToJoin(jonas, getInviteCode(firstLobby), true).getCode())
                .as("nobody was left there")
                .isEqualTo("INVITE_CODE_INVALID");

        var thirdLobby = requestLobby(jonas, game, true).parseJson();
        assertThat(findCurrentLobbyId(jonas)).isEqualTo(getId(thirdLobby));
        assertThat(findHostUserId(getLobby(mia, secondLobby))).isEqualTo(getOwnUserId(firstLobby));
    }

    @Test
    void aSwitchThatFailsKeepsThePlayerInTheOldLobby() {
        var game = publishGame(2);
        var mia = registerPlayer("mia");
        var currentLobby = createLobby(mia, game);
        var fullLobby = createLobby(registerPlayer("jonas"), game);
        joinLobby(registerPlayer("lea"), fullLobby);

        assertThat(requestToJoin(mia, getInviteCode(fullLobby), true).getCode()).isEqualTo("LOBBY_FULL");
        assertThat(requestToJoin(mia, "ABCDEFGH", true).getCode()).isEqualTo("INVITE_CODE_INVALID");
        assertThat(requestLobby(mia, "unknown-game", true).getCode()).isEqualTo("GAME_NOT_FOUND");

        assertThat(getLobby(mia, currentLobby)).isEqualTo(currentLobby);
    }

    @Test
    void membersSetTheirOwnReadyStatusAndTakeItBack() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        joinLobby(jonas, lobby);

        assertThat(setReady(jonas, lobby, true).status()).isEqualTo(204);
        assertThat(findOwnMember(getLobby(jonas, lobby)).path("ready").asBoolean())
                .isTrue();
        assertThat(setReady(jonas, lobby, false).status()).isEqualTo(204);
        assertThat(findOwnMember(getLobby(jonas, lobby)).path("ready").asBoolean(true))
                .isFalse();

        assertThat(setReady(mia, lobby, false).status()).isEqualTo(204);
        assertThat(findOwnMember(getLobby(mia, lobby)).path("ready").asBoolean())
                .as("a host is always ready")
                .isTrue();
    }

    @Test
    void theLongestStandingMemberTakesOverFromAHostWhoLeaves() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lea = registerPlayer("lea");
        var lobby = createLobby(mia, publishGame(4));
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        var leaUserId = getOwnUserId(joinLobby(lea, lobby));

        assertThat(leaveLobby(mia, lobby).status()).isEqualTo(204);

        var remainingLobby = getLobby(lea, lobby);
        assertThat(getUserIds(remainingLobby)).containsExactly(jonasUserId, leaUserId);
        assertThat(findHostUserId(remainingLobby)).isEqualTo(jonasUserId);
        assertThat(findCurrentLobbyId(mia)).isEmpty();

        // Whoever comes back starts at the end of the line.
        joinLobby(mia, lobby);
        leaveLobby(jonas, lobby);
        assertThat(findHostUserId(getLobby(mia, lobby))).isEqualTo(leaUserId);
    }

    @Test
    void aLobbyWithoutMembersIsClosed() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));

        leaveLobby(mia, lobby);

        assertThat(mia.callApi(getPath(lobby)).getCode()).isEqualTo("LOBBY_NOT_FOUND");
        assertThat(requestToJoin(mia, getInviteCode(lobby), false).getCode()).isEqualTo("INVITE_CODE_INVALID");
    }

    @Test
    void playersJoinWhileAGameIsRunning() {
        var lobby = createLobby(registerPlayer("mia"), publishGame(2));
        setInGame(lobby);

        assertThat(joinLobby(registerPlayer("jonas"), lobby).path("status").asString())
                .isEqualTo("IN_GAME");
        assertThat(requestToJoin(registerPlayer("lea"), getInviteCode(lobby), false)
                        .getCode())
                .isEqualTo("LOBBY_FULL");
    }

    @Test
    void theSizeFollowsTheActiveVersionOfTheGame() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(2));
        joinLobby(registerPlayer("jonas"), lobby);

        approveVersion("1.1.0", 3);
        assertThat(joinLobby(registerPlayer("lea"), lobby)
                        .path("game")
                        .path("maxPlayers")
                        .asInt())
                .isEqualTo(3);

        approveVersion("1.2.0", 2);
        assertThat(getUserIds(getLobby(mia, lobby))).as("nobody is thrown out").hasSize(3);
        assertThat(requestToJoin(registerPlayer("ben"), getInviteCode(lobby), false)
                        .getCode())
                .isEqualTo("LOBBY_FULL");
    }

    @Test
    void aLobbyOutlivesItsGame() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(3));
        developer.uploadFile("/api/v1/developer/games/" + slug + "/image", createPng(), "image/png");
        assertThat(getLobby(mia, lobby).path("game").path("hasImage").asBoolean())
                .isTrue();

        setGameStatus("DISABLED");
        var disabledGame = getLobby(mia, lobby).path("game");
        assertThat(disabledGame.path("playable").asBoolean(true)).isFalse();
        assertThat(disabledGame.path("hasImage").asBoolean(true))
                .as("players cannot load it anymore")
                .isFalse();

        setGameStatus("ACTIVE");
        assertThat(getLobby(mia, lobby).path("game").path("playable").asBoolean())
                .isTrue();
        withdrawAsDeveloper("1.0.0");
        var withdrawnGame = getLobby(mia, lobby).path("game");
        assertThat(withdrawnGame.path("playable").asBoolean(true)).isFalse();
        assertThat(withdrawnGame.path("name").asString()).isEqualTo("Test Game 1.0.0");
        assertThat(withdrawnGame.path("maxPlayers").asInt()).isEqualTo(3);
    }

    private static byte[] createPng() {
        return new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0, 0, 0, 0};
    }

    @Test
    void aGameWithoutAVersionIsStillWhatWasPlayedLast() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        clock.advance(Duration.ofSeconds(1));
        approveVersion("1.1.0", 2);

        withdrawAsDeveloper("1.1.0");
        withdrawAsDeveloper("1.0.0");

        var game = getLobby(mia, lobby).path("game");
        assertThat(game.path("playable").asBoolean(true)).isFalse();
        assertThat(game.path("maxPlayers").asInt()).isEqualTo(4);
        joinLobby(registerPlayer("jonas"), lobby);
        joinLobby(registerPlayer("lena"), lobby);
    }

    @Test
    void theRevisionGrowsWithEveryChange() {
        var mia = registerPlayer("mia");
        var jonas = registerPlayer("jonas");
        var lobby = createLobby(mia, publishGame(4));
        var lastRevision = getRevision(lobby);
        var changes = List.<Runnable>of(
                () -> joinLobby(jonas, lobby),
                () -> setReady(jonas, lobby, true),
                () -> changeGame(mia, lobby, slug),
                () -> handOverHost(mia, lobby, getUserIds(getLobby(mia, lobby)).getLast()),
                () -> leaveLobby(jonas, lobby));

        for (var change : changes) {
            change.run();
            var revision = getRevision(getLobby(mia, lobby));
            assertThat(revision).isGreaterThan(lastRevision);
            lastRevision = revision;
        }
        assertThat(getRevision(getLobby(mia, lobby)))
                .as("looking changes nothing")
                .isEqualTo(lastRevision);
    }

    private static long getRevision(JsonNode lobby) {
        return lobby.path("revision").asLong();
    }

    @Test
    void nobodyLearnsTheIdsFromKeycloak() {
        var username = "secret-" + UUID.randomUUID().toString().substring(0, 8);
        var mia = openBrowserWithNewAccount(username);
        var jonas = registerPlayer("jonas");
        joinLobby(jonas, createLobby(mia, publishGame(4)));

        var keycloakSubject = KEYCLOAK.findUser(username).path("id").asString();

        assertThat(keycloakSubject).isNotEmpty();
        assertThat(jonas.getReceivedFromHub()).contains(username).doesNotContain(keycloakSubject);
    }
}
