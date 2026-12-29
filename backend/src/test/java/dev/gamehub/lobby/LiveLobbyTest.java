package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import dev.gamehub.support.WebSocketConnection;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** What the open pages of a lobby receive without asking. */
class LiveLobbyTest extends LobbyTest {

    /** The acceptance criterion of work package 3.2. */
    private static final Duration ONE_SECOND = Duration.ofSeconds(1);

    private static final Duration RECONNECT_PERIOD = Duration.ofMillis(1500);

    private static final Duration PING_INTERVAL = Duration.ofMillis(700);

    @DynamicPropertySource
    static void waitShorterForLostPlayers(DynamicPropertyRegistry registry) {
        registry.add("gamehub.lobby.reconnect-period", () -> RECONNECT_PERIOD.toMillis() + "ms");
        registry.add("gamehub.lobby.ping-interval", () -> PING_INTERVAL.toMillis() + "ms");
    }

    static WebSocketConnection openLobby(Browser player, JsonNode lobby) {
        return player.openWebSocket("/ws/lobbies/" + getId(lobby), Browser.HUB);
    }

    private static void awaitLatest(
            WebSocketConnection page, Function<JsonNode, Object> readProperty, Object expected) {
        await().atMost(ONE_SECOND)
                .pollInterval(Duration.ofMillis(20))
                .untilAsserted(() ->
                        assertThat(readProperty.apply(page.getLatestMessage())).isEqualTo(expected));
    }

    private static void assertDone(Page answer) {
        assertThat(answer.status()).as(answer.body()).isBetween(200, 299);
    }

    /** The members in order, the host with a star, whoever is ready with a plus. */
    private static List<String> describeMembers(JsonNode lobby) {
        return lobby.path("members")
                .valueStream()
                .map(member -> member.path("displayName").asString().split("-")[0]
                        + (member.path("host").asBoolean() ? "*" : "")
                        + (member.path("ready").asBoolean() ? "+" : ""))
                .toList();
    }

    private static List<String> findConnectedMembers(JsonNode lobby) {
        return lobby.path("members")
                .valueStream()
                .filter(member -> member.path("connected").asBoolean())
                .map(member -> member.path("displayName").asString().split("-")[0])
                .toList();
    }

    @Test
    void thePageStartsWithTheWholeLobbyFromTheViewOfThePlayer() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var jonas = registerPlayer("jonas");
        joinLobby(jonas, lobby);

        var page = openLobby(jonas, lobby);

        awaitLatest(page, message -> message, getLobby(jonas, lobby));
        assertThat(findOwnMember(page.getLatestMessage()).path("displayName").asString())
                .startsWith("jonas");
    }

    @Test
    void everyoneSeesEveryChangeWithinASecond() {
        var firstGame = publishGame(4);
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, firstGame);
        var miasPage = openLobby(mia, lobby);
        awaitLatest(miasPage, LiveLobbyTest::describeMembers, List.of("mia*+"));

        var jonas = registerPlayer("jonas");
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        awaitLatest(miasPage, LiveLobbyTest::describeMembers, List.of("mia*+", "jonas+"));
        var jonasPage = openLobby(jonas, lobby);

        assertDone(setReady(jonas, lobby, false));
        for (var page : List.of(miasPage, jonasPage)) {
            awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia*+", "jonas"));
        }
        assertDone(setReady(jonas, lobby, true));
        for (var page : List.of(miasPage, jonasPage)) {
            awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia*+", "jonas+"));
        }
        var secondGame = publishGame(3);
        assertDone(changeGame(mia, lobby, secondGame));
        for (var page : List.of(miasPage, jonasPage)) {
            awaitLatest(page, message -> message.path("game").path("slug").asString(), secondGame);
            awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia*+", "jonas"));
        }
        assertDone(handOverHost(mia, lobby, jonasUserId));
        for (var page : List.of(miasPage, jonasPage)) {
            awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia", "jonas*+"));
        }
        assertDone(leaveLobby(mia, lobby));
        awaitLatest(jonasPage, LiveLobbyTest::describeMembers, List.of("jonas*+"));
    }

    @Test
    void changesFromOutsideTheLobbyAlsoAppear() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var jonas = registerPlayer("jonas");
        joinLobby(jonas, lobby);
        var page = openLobby(mia, lobby);

        assertDone(jonas.callApi("PATCH", "/api/v1/me", "{\"displayName\":\"Captain\"}"));
        awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia*+", "Captain+"));

        approveVersion("1.1.0", 6);
        awaitLatest(page, message -> message.path("game").path("maxPlayers").asInt(), 6);

        assertDone(developer.uploadFile(
                "/api/v1/developer/games/" + slug + "/image",
                new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n', 0, 0, 0, 0},
                "image/png"));
        awaitLatest(page, message -> message.path("game").path("hasImage").asBoolean(), true);

        setGameStatus("DISABLED");
        awaitLatest(page, message -> message.path("game").path("playable").asBoolean(), false);
    }

    @Test
    void whoeverIsNoLongerInTheLobbyLearnsWhy() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var jonas = registerPlayer("jonas");
        var jonasUserId = getOwnUserId(joinLobby(jonas, lobby));
        var lea = registerPlayer("lea");
        joinLobby(lea, lobby);
        var miasPage = openLobby(mia, lobby);
        var jonasPage = openLobby(jonas, lobby);
        var leasPage = openLobby(lea, lobby);

        assertDone(removeMember(mia, lobby, jonasUserId));
        assertThat(jonasPage.awaitCloseCode()).as("removed").isEqualTo(4001);

        assertDone(leaveLobby(lea, lobby));
        assertThat(leasPage.awaitCloseCode()).as("left").isEqualTo(4003);

        assertDone(leaveLobby(mia, lobby));
        assertThat(miasPage.awaitCloseCode()).as("closed").isEqualTo(4002);
        assertThat(jonasPage.getMessages())
                .noneMatch(message -> describeMembers(message).equals(List.of("mia*+", "lea+")));
    }

    @Test
    void onlyMembersOnThePagesOfTheHubCanConnect() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var path = "/ws/lobbies/" + getId(lobby);
        var stranger = registerPlayer("stranger");

        assertThat(openLobby(stranger, lobby).getRefusalStatus()).isEqualTo(404);
        assertThat(mia.openWebSocket("/ws/lobbies/" + UUID.randomUUID(), Browser.HUB)
                        .getRefusalStatus())
                .isEqualTo(404);
        assertThat(mia.openWebSocket("/ws/lobbies/1", Browser.HUB).getRefusalStatus())
                .isEqualTo(404);
        assertThat(openLobby(openBrowser(), lobby).getRefusalStatus())
                .as("not logged in")
                .isEqualTo(401);
        for (var origin : List.of("http://gs-1.play.localhost:8088", "null", Browser.HUB + ".evil.example")) {
            assertThat(mia.openWebSocket(path, origin).getRefusalStatus())
                    .as(origin)
                    .isEqualTo(403);
        }
        assertThat(mia.openWebSocket(path, null).getRefusalStatus())
                .as("no origin")
                .isEqualTo(403);
        assertThat(openLobby(mia, lobby).getRefusalStatus()).isZero();
    }

    @Test
    void othersSeeWhoIsNotConnectedAnymore() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var jonas = registerPlayer("jonas");
        joinLobby(jonas, lobby);
        var miasPage = openLobby(mia, lobby);
        var jonasPage = openLobby(jonas, lobby);
        awaitLatest(miasPage, LiveLobbyTest::findConnectedMembers, List.of("mia", "jonas"));

        var messageCount = miasPage.getMessages().size();
        jonasPage.close();
        jonasPage = openLobby(jonas, lobby);
        var secondPage = openLobby(jonas, lobby);
        secondPage.close();
        await().during(RECONNECT_PERIOD.plusMillis(500))
                .atMost(Duration.ofSeconds(5))
                .untilAsserted(() -> assertThat(miasPage.getMessages().stream().skip(messageCount))
                        .as("a short interruption is nothing special")
                        .allMatch(message -> findConnectedMembers(message).size() == 2));

        jonasPage.loseConnection();
        await().atMost(RECONNECT_PERIOD.plusSeconds(2))
                .untilAsserted(() -> assertThat(findConnectedMembers(miasPage.getLatestMessage()))
                        .containsExactly("mia"));
        assertThat(describeMembers(miasPage.getLatestMessage()))
                .as("still a member")
                .hasSize(2);

        openLobby(jonas, lobby);
        awaitLatest(miasPage, LiveLobbyTest::findConnectedMembers, List.of("mia", "jonas"));
    }

    @Test
    void aNetworkThatDisappearsSilentlyIsNoticed() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var jonas = registerPlayer("jonas");
        joinLobby(jonas, lobby);
        var miasPage = openLobby(mia, lobby);
        var jonasPage = openLobby(jonas, lobby);
        awaitLatest(miasPage, LiveLobbyTest::findConnectedMembers, List.of("mia", "jonas"));

        jonasPage.stopAnswering();

        await().atMost(PING_INTERVAL.multipliedBy(4).plus(RECONNECT_PERIOD).plusSeconds(2))
                .untilAsserted(() -> assertThat(findConnectedMembers(miasPage.getLatestMessage()))
                        .containsExactly("mia"));
        assertThat(miasPage.isClosed()).as("mia answers").isFalse();
    }

    @Test
    void whoeverJoinsWithoutOpeningTheLobbyIsShownAsNotConnected() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var page = openLobby(mia, lobby);

        joinLobby(registerPlayer("jonas"), lobby);

        awaitLatest(page, LiveLobbyTest::findConnectedMembers, List.of("mia", "jonas"));
        await().atMost(RECONNECT_PERIOD.plusSeconds(2))
                .untilAsserted(() -> assertThat(findConnectedMembers(page.getLatestMessage()))
                        .containsExactly("mia"));
    }

    @Test
    void messagesFromTheBrowserAreIgnored() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(4));
        var page = openLobby(mia, lobby);

        page.sendText("{\"ready\":true}");
        joinLobby(registerPlayer("jonas"), lobby);

        awaitLatest(page, LiveLobbyTest::describeMembers, List.of("mia*+", "jonas+"));
    }

    /** More changes and pages than database connections. */
    @Test
    void allPagesEndWithTheSameStateHoweverManyChangesHappenAtOnce() {
        var mia = registerPlayer("mia");
        var lobby = createLobby(mia, publishGame(8));
        var players = new ArrayList<Browser>();
        var pages = new ArrayList<WebSocketConnection>();
        for (var number = 0; number < 5; number++) {
            var player = registerPlayer("player" + number);
            joinLobby(player, lobby);
            players.add(player);
            for (var tab = 0; tab < 4; tab++) pages.add(openLobby(player, lobby));
        }

        for (var round = 0; round < 4; round++) {
            var isReady = round % 2 == 0;
            var requests = new ArrayList<Supplier<Page>>();
            for (var player : players) {
                for (var click = 0; click < 3; click++) requests.add(() -> setReady(player, lobby, isReady));
            }
            assertThat(sendTogether(requests)).containsOnly(204);
            var finalState = describeMembers(getLobby(mia, lobby));
            for (var page : pages) awaitLatest(page, LiveLobbyTest::describeMembers, finalState);
        }
    }
}
