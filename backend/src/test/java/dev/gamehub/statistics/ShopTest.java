package dev.gamehub.statistics;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.session.SessionTest;
import dev.gamehub.support.Browser;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Players spend their volts and others see it. The rules are part of WardrobeTest. */
class ShopTest extends SessionTest {

    private static final String LOOK_WITH_FRAME = "{\"frame\":\"FRAME_VIOLET\"}";

    private JsonNode lobby;

    /** Mia wins and has 115 volts, enough for one of the cheapest items. */
    @BeforeEach
    void playOnce() {
        lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        instance.redeem(requestCode(mia, sessionId));
        instance.redeem(requestCode(jonas, sessionId));
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
    }

    private static JsonNode getShop(Browser player) {
        var answer = player.callApi("/api/v1/me/shop");
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson();
    }

    private static int getBalance(Browser player) {
        return getShop(player).path("balance").asInt();
    }

    private static List<String> findOwned(Browser player) {
        return getShop(player)
                .path("items")
                .valueStream()
                .filter(item -> item.path("owned").asBoolean())
                .map(item -> item.path("item").asString())
                .toList();
    }

    private static Browser.Page buy(Browser player, String item) {
        return player.callApi("PUT", "/api/v1/me/shop/items/" + item, null);
    }

    private static Browser.Page wear(Browser player, String look) {
        return player.callApi("PUT", "/api/v1/me/look", look);
    }

    @Test
    void buyingAnOutfitIsAtomicAndSafeToRepeat() {
        var path = "/api/v1/me/look?buyMissing=true";
        var tooMuch = """
                {"frame":"FRAME_VIOLET","title":"TITLE_LUCKY"}
                """;
        assertThat(mia.callApi("PUT", path, tooMuch).getCode()).isEqualTo("NOT_ENOUGH_VOLTS");
        assertThat(getBalance(mia)).isEqualTo(115);
        assertThat(findOwned(mia)).isEmpty();
        assertThat(mia.callApi("PUT", path, LOOK_WITH_FRAME).status()).isEqualTo(204);
        assertThat(mia.callApi("PUT", path, LOOK_WITH_FRAME).status()).isEqualTo(204);
        assertThat(getBalance(mia)).isEqualTo(15);
        assertThat(mia.callApi("/api/v1/me/look").body()).isEqualTo(LOOK_WITH_FRAME);
    }

    @Test
    void aPlayerBuysAndWearsAnItem() {
        assertThat(getBalance(mia)).isEqualTo(115);
        assertThat(findOwned(mia)).isEmpty();

        assertThat(buy(mia, "FRAME_VIOLET").status()).isEqualTo(204);
        assertThat(wear(mia, LOOK_WITH_FRAME).status()).isEqualTo(204);

        assertThat(getBalance(mia)).isEqualTo(15);
        assertThat(findOwned(mia)).containsExactly("FRAME_VIOLET");
        assertThat(mia.callApi("/api/v1/me/look").body()).isEqualTo(LOOK_WITH_FRAME);
        assertThat(mia.callApi("/api/v1/me/achievements")
                        .parseJson()
                        .path("volts")
                        .asInt())
                .as("what was earned stays the same")
                .isEqualTo(115);
    }

    @Test
    void refusedPurchasesChangeNothing() {
        assertThat(buy(mia, "PICTURE_KING").getCode()).isEqualTo("NOT_ENOUGH_VOLTS");
        assertThat(buy(mia, "FRAME_GOLD").getCode()).isEqualTo("NOT_FOR_SALE");
        assertThat(buy(mia, "FRAME_UNKNOWN").status()).isEqualTo(400);
        assertThat(wear(mia, LOOK_WITH_FRAME).getCode()).isEqualTo("ITEM_NOT_OWNED");

        assertThat(getBalance(mia)).isEqualTo(115);
        assertThat(findOwned(mia)).isEmpty();
        assertThat(mia.callApi("/api/v1/me/look").body()).isEqualTo("{}");
    }

    /** Two tabs must not spend the same volts. */
    @Test
    void theSameVoltsCannotBeSpentTwice() {
        var items = List.of("FRAME_VIOLET", "FRAME_CORAL", "TITLE_FRESHLY_CHARGED");

        var statuses =
                sendTogether(items.stream().map(item -> createPurchase(item)).toList());

        assertThat(statuses).containsExactlyInAnyOrder(204, 409, 409);
        assertThat(findOwned(mia)).hasSize(1);
        assertThat(getBalance(mia)).isEqualTo(15);
    }

    private Supplier<Browser.Page> createPurchase(String item) {
        return () -> buy(mia, item);
    }

    @Test
    void aDoubleClickPaysOnce() {
        var statuses = mia.callInParallel(4, () -> buy(mia, "FRAME_VIOLET"));

        assertThat(statuses).containsOnly(204);
        assertThat(getBalance(mia)).isEqualTo(15);
    }

    @Test
    void othersSeeTheLookInTheLobbyAndTheLeaderboard() {
        buy(mia, "FRAME_VIOLET");
        wear(mia, LOOK_WITH_FRAME);
        var userId = getOwnUserId(getLobby(mia, lobby));

        var looks = jonas.callApi("/api/v1/looks?userIds=" + userId + "&userIds=" + UUID.randomUUID());
        assertThat(looks.body()).isEqualTo("[{\"userId\":\"" + userId + "\",\"look\":" + LOOK_WITH_FRAME + "}]");

        // Only this lobby has played its game.
        var gameSlug = lobby.path("game").path("slug").asString();
        var entries = jonas.callApi("/api/v1/leaderboard?period=ALL&gameSlug=" + gameSlug)
                .parseJson()
                .path("entries");
        assertThat(entries.valueStream().map(entry -> entry.path("look").toString()))
                .containsExactly(LOOK_WITH_FRAME, "{}");
    }

    @Test
    void nothingIsLeftOfADeletedAccount() {
        buy(mia, "FRAME_VIOLET");
        wear(mia, LOOK_WITH_FRAME);
        var userId = UUID.fromString(getOwnUserId(getLobby(mia, lobby)));
        assertThat(countRows("purchase", userId)).isEqualTo(1);

        assertThat(mia.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        assertThat(countRows("wardrobe", userId)).isZero();
        assertThat(countRows("purchase", userId)).isZero();
    }

    private int countRows(String table, UUID userId) {
        return jdbc.sql("select count(*) from statistics." + table + " where user_id = :userId")
                .param("userId", userId)
                .query(Integer.class)
                .single();
    }

    @Test
    void onlySelectedDetailsAreSharedAndCanBeWithdrawn() {
        var path = "/api/v1/players/" + getOwnUserId(getLobby(mia, lobby)) + "/showcase";
        var ownPath = "/api/v1/me/showcase";
        var empty = "{\"achievements\":[]}";
        var clearChoice = "{\"shareLook\":false,\"achievements\":[]}";
        var visitor = openBrowser();
        assertThat(visitor.callApi(path).status()).isEqualTo(401);
        assertThat(visitor.callApi(ownPath).status()).isEqualTo(401);
        assertThat(visitor.callApi("PUT", ownPath, clearChoice).status()).isIn(401, 403);
        assertThat(jonas.callApi(path).body()).isEqualTo(empty);
        assertThat(mia.callApi("PUT", ownPath, "{\"shareLook\":false,\"achievements\":[\"BIG_WIN\"]}")
                        .getCode())
                .isEqualTo("ACHIEVEMENT_INVALID");
        var choice = toJson(java.util.Map.of(
                "shareLook",
                true,
                "favoriteGame",
                lobby.path("game").path("slug").asString(),
                "achievements",
                List.of("FIRST_WIN")));
        assertThat(mia.callApi("PUT", ownPath, choice).status()).isEqualTo(204);
        var shared = jonas.callApi(path).parseJson();
        assertThat(shared.has("look")).isTrue();
        assertThat(shared.path("favoriteGame")).isEqualTo(lobby.path("game").path("slug"));
        assertThat(shared.path("achievements").get(0).asString()).isEqualTo("FIRST_WIN");
        assertThat(jonas.callApi(ownPath).body()).isEqualTo(empty);
        assertThat(mia.callApi("PUT", ownPath, clearChoice).status()).isEqualTo(204);
        assertThat(jonas.callApi(path).body()).isEqualTo(empty);
    }

    @Test
    void visitorsHaveNoShop() {
        var visitor = openBrowser();
        for (var path : List.of("/api/v1/me/shop", "/api/v1/me/look", "/api/v1/looks?userIds=" + UUID.randomUUID())) {
            assertThat(visitor.callApi(path).status()).as(path).isEqualTo(401);
        }
    }
}
