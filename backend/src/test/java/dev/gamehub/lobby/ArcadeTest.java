package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import dev.gamehub.support.WebSocketConnection;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Players walk around in the arcade and see who else is online. */
class ArcadeTest extends LobbyTest {

    private static final String ANY_PAGE = "/ws/me";
    private static final String ARCADE = "/ws/arcade";

    private final List<WebSocketConnection> openPages = new ArrayList<>();
    private Browser mia;
    private Browser jonas;
    private WebSocketConnection arcadeOfMia;

    @DynamicPropertySource
    static void waitShorterForLostPlayers(DynamicPropertyRegistry registry) {
        registry.add("gamehub.lobby.reconnect-period", () -> "500ms");
    }

    @BeforeEach
    void miaIsInTheArcade() {
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
        arcadeOfMia = open(mia, ARCADE);
    }

    @AfterEach
    void closePages() {
        openPages.forEach(WebSocketConnection::loseConnection);
    }

    private WebSocketConnection open(Browser player, String path) {
        var connection = player.openWebSocket(path, Browser.HUB);
        openPages.add(connection);
        return connection;
    }

    private static Page walk(Browser player, Object x, Object z, Object targetX, Object targetZ) {
        return player.callApi(
                "PUT",
                "/api/v1/arcade/visitors/me/walk",
                toJson(Map.of("x", x, "z", z, "targetX", targetX, "targetZ", targetZ)));
    }

    private static Page makeGesture(Browser player, String gesture) {
        return player.callApi("POST", "/api/v1/arcade/visitors/me/gestures", toJson(Map.of("gesture", gesture)));
    }

    /** Only the players of this test, because others may be online as well. */
    private static List<JsonNode> find(JsonNode arcade, String list, String name) {
        return arcade.path(list)
                .valueStream()
                .filter(player -> player.path("displayName").asString().startsWith(name))
                .toList();
    }

    private void awaitJonas(int countInArcade, int countElsewhere) {
        await().atMost(Duration.ofSeconds(5)).untilAsserted(() -> {
            assertThat(arcadeOfMia.getMessages()).isNotEmpty();
            var arcade = arcadeOfMia.getLatestMessage();
            assertThat(find(arcade, "visitors", "jonas-")).hasSize(countInArcade);
            assertThat(find(arcade, "elsewhere", "jonas-")).hasSize(countElsewhere);
        });
    }

    @Test
    void visitorsSeeWhoIsOnlineAndWhoIsInTheArcade() {
        awaitJonas(0, 0);

        open(jonas, ANY_PAGE);
        awaitJonas(0, 1);

        var arcadeOfJonas = open(jonas, ARCADE);
        awaitJonas(1, 0);

        arcadeOfJonas.close();
        awaitJonas(0, 1);
    }

    @Test
    void whoeverClosesAllPagesDisappears() {
        var pageOfJonas = open(jonas, ANY_PAGE);
        awaitJonas(0, 1);

        pageOfJonas.close();

        awaitJonas(0, 0);
    }

    @Test
    void nobodyIsInTheirOwnLists() {
        open(mia, ANY_PAGE);
        open(jonas, ARCADE);
        awaitJonas(1, 0);

        var arcade = mia.callApi("/api/v1/arcade").parseJson();

        assertThat(arcade.path("visible").asBoolean()).isTrue();
        assertThat(arcade.path("walkingSpeed").asDouble()).isPositive();
        assertThat(find(arcade, "visitors", "jonas-")).hasSize(1);
        for (var name : List.of("visitors", "elsewhere")) {
            assertThat(find(arcade, name, "mia-")).as(name).isEmpty();
        }
    }

    @Test
    void othersSeeWhereSomebodyWalks() {
        open(jonas, ARCADE);
        awaitJonas(1, 0);

        assertThat(walk(jonas, 1, -2, 1, -400).status()).isEqualTo(204);

        await().untilAsserted(() -> {
            var visitor =
                    find(arcadeOfMia.getLatestMessage(), "visitors", "jonas-").getFirst();
            assertThat(visitor.path("targetZ").asDouble()).isEqualTo(-400);
            assertThat(visitor.path("x").asDouble()).isEqualTo(1);
            assertThat(visitor.path("z").asDouble()).isCloseTo(-2, within(20.0));
        });

        // Whoever comes later sees them where they are by then, and not where they started.
        clock.advance(Duration.ofSeconds(10));
        assertThat(arcadeOfMia.isClosed()).isFalse();
        var later = mia.callApi("/api/v1/arcade").parseJson();
        assertThat(find(later, "visitors", "jonas-").getFirst().path("z").asDouble())
                .isBetween(-399.0, -80.0);
    }

    @Test
    void manyCanWalkAtTheSameTime() {
        open(jonas, ARCADE);
        awaitJonas(1, 0);
        List<Supplier<Page>> requests = List.of(() -> walk(mia, 0, 0, 3, -3), () -> walk(jonas, 0, 0, 5, -5));

        assertThat(sendTogether(requests)).containsOnly(204);

        await().untilAsserted(() -> assertThat(find(arcadeOfMia.getLatestMessage(), "visitors", "jonas-")
                        .getFirst()
                        .path("targetX")
                        .asDouble())
                .isEqualTo(5));
    }

    @Test
    void othersSeeEveryGestureAlsoIfSomebodyRepeatsIt() {
        open(jonas, ARCADE);
        awaitJonas(1, 0);
        assertThat(find(arcadeOfMia.getLatestMessage(), "visitors", "jonas-")
                        .getFirst()
                        .path("gestureCount")
                        .asInt())
                .isZero();

        for (var count = 1; count <= 2; count++) {
            assertThat(makeGesture(jonas, "JUMP").status()).isEqualTo(204);
            var expectedCount = count;
            await().untilAsserted(() -> {
                var visitor = find(arcadeOfMia.getLatestMessage(), "visitors", "jonas-")
                        .getFirst();
                assertThat(visitor.path("gesture").asString()).isEqualTo("JUMP");
                assertThat(visitor.path("gestureCount").asInt()).isEqualTo(expectedCount);
            });
        }
    }

    @Test
    void noGestureGetsLostWhenManyMakeOneAtTheSameTime() {
        open(jonas, ARCADE);
        awaitJonas(1, 0);

        assertThat(sendTogether(Collections.nCopies(6, () -> makeGesture(jonas, "WAVE"))))
                .containsOnly(204);

        var arcade = mia.callApi("/api/v1/arcade").parseJson();
        assertThat(find(arcade, "visitors", "jonas-")
                        .getFirst()
                        .path("gestureCount")
                        .asInt())
                .isEqualTo(6);
    }

    @Test
    void onlyVisitorsMakeGesturesAndOnlyThoseThatExist() {
        assertThat(makeGesture(jonas, "JUMP").getCode()).isEqualTo("NOT_IN_ARCADE");
        assertThat(makeGesture(mia, "EXPLODE").status()).isEqualTo(400);
        assertThat(mia.callApi("POST", "/api/v1/arcade/visitors/me/gestures", "{}")
                        .status())
                .isEqualTo(400);
    }

    @Test
    void onlyVisitorsWalkAndOnlyWithinTheArcade() {
        assertThat(walk(jonas, 0, 0, 1, 1).getCode()).isEqualTo("NOT_IN_ARCADE");
        for (var place : List.of(501, -501, "NaN", "Infinity")) {
            assertThat(walk(mia, 0, 0, place, 0).status()).as("%s", place).isEqualTo(400);
            assertThat(walk(mia, 0, place, 0, 0).status()).as("%s", place).isEqualTo(400);
        }
    }

    @Test
    void whoeverHidesThatTheyAreOnlineStaysUnseen() {
        open(jonas, ANY_PAGE);
        var arcadeOfJonas = open(jonas, ARCADE);
        awaitJonas(1, 0);

        jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":false}");

        awaitJonas(0, 0);
        await().untilAsserted(() -> assertThat(
                        arcadeOfJonas.getLatestMessage().path("visible").asBoolean(true))
                .isFalse());
        assertThat(find(arcadeOfJonas.getLatestMessage(), "visitors", "mia-")).hasSize(1);

        jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":true}");

        awaitJonas(1, 0);
    }

    @Test
    void aNewNameAppearsAndADeletedAccountDisappears() {
        open(jonas, ARCADE);
        awaitJonas(1, 0);

        jonas.callApi("PATCH", "/api/v1/me", "{\"displayName\":\"Captain\"}");
        await().untilAsserted(() -> assertThat(find(arcadeOfMia.getLatestMessage(), "visitors", "Captain"))
                .hasSize(1));

        jonas.callApi("DELETE", "/api/v1/me", null);
        await().untilAsserted(() -> assertThat(find(arcadeOfMia.getLatestMessage(), "visitors", "Captain"))
                .isEmpty());
    }

    @Test
    void strangersAndOtherWebsitesGetNothing() {
        assertThat(openBrowser().openWebSocket(ARCADE, Browser.HUB).getRefusalStatus())
                .isEqualTo(401);
        assertThat(jonas.openWebSocket(ARCADE, "http://evil.example").getRefusalStatus())
                .isEqualTo(403);
        assertThat(openBrowser().callApi("/api/v1/arcade").status()).isEqualTo(401);
        assertThat(walk(openBrowser(), 0, 0, 1, 1).status()).isIn(401, 403);
        assertThat(makeGesture(openBrowser(), "JUMP").status()).isIn(401, 403);
    }
}
