package dev.gamehub.lobby;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import dev.gamehub.support.WebSocketConnection;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Players become friends and see which of their friends are online. */
class FriendTest extends LobbyTest {

    private final List<WebSocketConnection> openPages = new ArrayList<>();

    private Browser mia;
    private Browser jonas;
    private String miaUserId;
    private String jonasUserId;

    @BeforeEach
    void twoPlayersDoNotKnowEachOther() {
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
        miaUserId = findUserId(jonas, mia);
        jonasUserId = findUserId(mia, jonas);
    }

    @AfterEach
    void closePages() {
        openPages.forEach(WebSocketConnection::loseConnection);
    }

    private static String readDisplayName(Browser player) {
        return player.callApi("/api/v1/me").parseJson().path("displayName").asString();
    }

    private static Page search(Browser player, String displayName) {
        return player.callApi("/api/v1/players?displayName=" + URLEncoder.encode(displayName, StandardCharsets.UTF_8));
    }

    private static String findUserId(Browser searchingPlayer, Browser otherPlayer) {
        var foundPlayers = search(searchingPlayer, readDisplayName(otherPlayer)).parseJson();
        assertThat(foundPlayers).hasSize(1);
        return foundPlayers.path(0).path("userId").asString();
    }

    private static Page addFriend(Browser player, String userId) {
        return player.callApi("PUT", "/api/v1/me/friends/" + userId, null);
    }

    private static Page removeFriend(Browser player, String userId) {
        return player.callApi("DELETE", "/api/v1/me/friends/" + userId, null);
    }

    private void becomeFriends() {
        assertThat(addFriend(mia, jonasUserId).status()).isEqualTo(204);
        assertThat(addFriend(jonas, miaUserId).status()).isEqualTo(204);
    }

    private WebSocketConnection openAnyPage(Browser player) {
        var page = player.openWebSocket("/ws/me", Browser.HUB);
        openPages.add(page);
        await().untilAsserted(() -> assertThat(page.getMessages()).isNotEmpty());
        return page;
    }

    private static JsonNode readFriends(Browser player) {
        var answer = player.callApi("/api/v1/me/news");
        assertThat(answer.status()).as(answer.body()).isEqualTo(200);
        return answer.parseJson().path("friends");
    }

    private static List<String> getUserIds(JsonNode friendList, String group) {
        return friendList
                .path(group)
                .valueStream()
                .map(player -> player.path("userId").asString())
                .toList();
    }

    private static void assertThatNothingIsLeft(Browser player) {
        for (var group : List.of("friends", "received", "sent")) {
            assertThat(getUserIds(readFriends(player), group)).as(group).isEmpty();
        }
    }

    private static void awaitPresence(WebSocketConnection page, String presence) {
        await().atMost(Duration.ofSeconds(10))
                .untilAsserted(() -> assertThat(page.getLatestMessage()
                                .path("friends")
                                .path("friends")
                                .path(0)
                                .path("presence")
                                .asString())
                        .isEqualTo(presence));
    }

    @Test
    void playersBecomeFriendsOnceTheOtherOneAgrees() {
        var pageOfMia = openAnyPage(mia);
        var pageOfJonas = openAnyPage(jonas);

        for (var repetition = 0; repetition < 2; repetition++) {
            assertThat(addFriend(mia, jonasUserId).status()).isEqualTo(204);
        }

        await().untilAsserted(() -> {
            assertThat(getUserIds(pageOfJonas.getLatestMessage().path("friends"), "received"))
                    .containsExactly(miaUserId);
            assertThat(getUserIds(pageOfMia.getLatestMessage().path("friends"), "sent"))
                    .containsExactly(jonasUserId);
        });
        assertThat(getUserIds(readFriends(mia), "friends")).isEmpty();
        assertThat(getUserIds(readFriends(jonas), "friends")).isEmpty();

        for (var repetition = 0; repetition < 2; repetition++) {
            assertThat(addFriend(jonas, miaUserId).status()).isEqualTo(204);
        }

        awaitPresence(pageOfMia, "ONLINE");
        awaitPresence(pageOfJonas, "ONLINE");
        var friendsOfJonas = readFriends(jonas);
        assertThat(friendsOfJonas).isEqualTo(pageOfJonas.getLatestMessage().path("friends"));
        assertThat(getUserIds(friendsOfJonas, "received")).isEmpty();
        assertThat(getUserIds(readFriends(mia), "sent")).isEmpty();
        assertThat(pageOfMia.getLatestMessage().path("userId").asString()).isEqualTo(miaUserId);
    }

    @Test
    void whoeverAsksDoesNotLearnThatTheyWereDeclined() {
        addFriend(mia, jonasUserId);

        for (var repetition = 0; repetition < 2; repetition++) {
            assertThat(removeFriend(jonas, miaUserId).status()).isEqualTo(204);
        }

        assertThatNothingIsLeft(jonas);
        assertThat(getUserIds(readFriends(mia), "sent")).containsExactly(jonasUserId);

        addFriend(mia, jonasUserId);
        assertThatNothingIsLeft(jonas);

        addFriend(jonas, miaUserId);
        assertThat(getUserIds(readFriends(mia), "friends"))
                .as("jonas has changed his mind")
                .containsExactly(jonasUserId);
    }

    @Test
    void aRequestCanBeTakenBack() {
        addFriend(mia, jonasUserId);

        assertThat(removeFriend(mia, jonasUserId).status()).isEqualTo(204);

        assertThatNothingIsLeft(mia);
        assertThatNothingIsLeft(jonas);
    }

    @Test
    void bothCanEndAFriendship() {
        for (var player : List.of(mia, jonas)) {
            becomeFriends();
            assertThat(removeFriend(player, player == mia ? jonasUserId : miaUserId)
                            .status())
                    .isEqualTo(204);
            assertThatNothingIsLeft(mia);
            assertThatNothingIsLeft(jonas);
        }
    }

    @Test
    void playersWhoAskEachOtherAtTheSameTimeAreFriends() {
        for (var round = 0; round < 10; round++) {
            var requests = new ArrayList<Supplier<Page>>();
            for (var tab = 0; tab < 3; tab++) {
                requests.add(() -> addFriend(mia, jonasUserId));
                requests.add(() -> addFriend(jonas, miaUserId));
            }

            assertThat(sendTogether(requests)).containsOnly(204);

            assertThat(getUserIds(readFriends(mia), "friends")).containsExactly(jonasUserId);
            assertThat(getUserIds(readFriends(jonas), "friends")).containsExactly(miaUserId);
            removeFriend(mia, jonasUserId);
        }
    }

    @Test
    void friendsSeeWhoComesAndGoes() {
        becomeFriends();
        var pageOfMia = openAnyPage(mia);
        awaitPresence(pageOfMia, "OFFLINE");

        var pageOfJonas = openAnyPage(jonas);
        awaitPresence(pageOfMia, "ONLINE");

        pageOfJonas.close();
        awaitPresence(pageOfMia, "OFFLINE");
    }

    /** The live message comes with the change of the lobby, see {@code LiveSessionTest}. */
    @Test
    void friendsInAGameAreNotOffline() {
        becomeFriends();
        setInGame(createLobby(jonas, publishGame(3)));

        assertThat(readFriends(mia).path("friends").path(0).path("presence").asString())
                .isEqualTo("IN_GAME");
    }

    @Test
    void whoeverIsHiddenLooksOfflineToTheirFriends() {
        becomeFriends();
        var pageOfMia = openAnyPage(mia);
        openAnyPage(jonas);
        awaitPresence(pageOfMia, "ONLINE");

        jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":false}");
        awaitPresence(pageOfMia, "OFFLINE");

        jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":true}");
        awaitPresence(pageOfMia, "ONLINE");
    }

    @Test
    void strangersAndRequestsDoNotShowWhoIsOnline() {
        openAnyPage(jonas);
        addFriend(mia, jonasUserId);

        assertThat(readFriends(mia).path("sent").path(0).has("presence")).isFalse();
        assertThat(search(mia, readDisplayName(jonas)).parseJson().path(0).has("presence"))
                .isFalse();
    }

    @Test
    void aNewNameAppearsRightAway() {
        becomeFriends();
        var pageOfMia = openAnyPage(mia);

        jonas.callApi("PATCH", "/api/v1/me", toJson(Map.of("displayName", "Jojo")));

        await().untilAsserted(() -> assertThat(pageOfMia
                        .getLatestMessage()
                        .path("friends")
                        .path("friends")
                        .path(0)
                        .path("displayName")
                        .asString())
                .isEqualTo("Jojo"));
    }

    @Test
    void onlyTheWholeNameFindsSomebody() {
        var nameOfJonas = readDisplayName(jonas);

        assertThat(search(mia, " " + nameOfJonas.toUpperCase() + " ").parseJson())
                .hasSize(1);
        for (var name : List.of(nameOfJonas.substring(0, 8), "%", "jonas%", "", readDisplayName(mia))) {
            var answer = search(mia, name);
            assertThat(answer.status()).as(name).isEqualTo(200);
            assertThat(answer.parseJson()).as(name).isEmpty();
        }
    }

    @Test
    void nobodyCanAddThemselvesOrSomebodyUnknown() {
        assertThat(addFriend(mia, miaUserId).getCode()).isEqualTo("FRIEND_IS_SELF");
        assertThat(addFriend(mia, UUID.randomUUID().toString()).getCode()).isEqualTo("PLAYER_NOT_FOUND");
        assertThat(removeFriend(mia, UUID.randomUUID().toString()).status()).isEqualTo(204);
    }

    @Test
    void nobodyCanAcceptOrDeclineForSomebodyElse() {
        var lea = registerPlayer("lea");
        addFriend(mia, jonasUserId);

        removeFriend(lea, miaUserId);
        removeFriend(lea, jonasUserId);
        addFriend(lea, miaUserId);

        assertThat(getUserIds(readFriends(jonas), "received")).containsExactly(miaUserId);
        assertThat(getUserIds(readFriends(mia), "friends")).isEmpty();
    }

    @Test
    void whoeverDeletesTheirAccountDisappears() {
        var lea = registerPlayer("lea");
        becomeFriends();
        addFriend(lea, jonasUserId);
        var pageOfMia = openAnyPage(mia);

        assertThat(jonas.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        await().untilAsserted(
                        () -> assertThat(getUserIds(pageOfMia.getLatestMessage().path("friends"), "friends"))
                                .isEmpty());
        assertThatNothingIsLeft(lea);
        assertThat(jdbc.sql("""
                        select count(*) from user_account.friendship
                        where requester_id = :userId or addressee_id = :userId""")
                        .param("userId", UUID.fromString(jonasUserId))
                        .query(Integer.class)
                        .single())
                .isZero();
    }

    @Test
    void anAccountCanBeDeletedWhileOthersAskIt() {
        for (var round = 0; round < 6; round++) {
            var leaver = registerPlayer("leaver");
            var leaverUserId = findUserId(mia, leaver);

            var statuses = sendTogether(List.of(
                    () -> leaver.callApi("DELETE", "/api/v1/me", null),
                    () -> addFriend(mia, leaverUserId),
                    () -> addFriend(jonas, leaverUserId)));

            assertThat(statuses).contains(204).isSubsetOf(204, 404);
        }
        assertThatNothingIsLeft(mia);
    }

    @Test
    void visitorsSeeAndChangeNothing() {
        var visitor = openBrowser();

        assertThat(search(visitor, "mia").status()).isEqualTo(401);
        assertThat(visitor.callApi("/api/v1/me/news").status()).isEqualTo(401);
        assertThat(addFriend(visitor, miaUserId).status()).isIn(401, 403);
        assertThat(removeFriend(visitor, miaUserId).status()).isIn(401, 403);
        assertThatNothingIsLeft(mia);
    }
}
