package dev.gamehub.lobby;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;
import dev.gamehub.support.Browser;
import dev.gamehub.support.Browser.Page;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.security.GeneralSecurityException;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Calls reach players who have no page open. A web server of the test stands in for the push service. */
class PushTest extends LobbyTest {

    private static final String SUBSCRIPTIONS = "/api/v1/me/push-subscriptions";
    private static final String AUTH_SECRET = "BTBZMqHH6r4Tts7J_aSIgg";

    private record Delivery(Headers headers, byte[] body) {}

    private final List<Delivery> deliveries = new CopyOnWriteArrayList<>();
    private volatile int answerOfPushService = 201;
    private HttpServer pushService;

    private Browser mia;
    private Browser jonas;
    private String jonasUserId;
    private JsonNode lobby;

    @BeforeEach
    void startPushServiceAndLobby() throws IOException {
        pushService = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        pushService.createContext("/", exchange -> {
            deliveries.add(new Delivery(
                    exchange.getRequestHeaders(), exchange.getRequestBody().readAllBytes()));
            exchange.sendResponseHeaders(answerOfPushService, -1);
            exchange.close();
        });
        pushService.start();
        mia = registerPlayer("mia");
        jonas = registerPlayer("jonas");
        var lobbyOfJonas = createLobby(jonas, publishGame(4));
        jonasUserId = getOwnUserId(lobbyOfJonas);
        leaveLobby(jonas, lobbyOfJonas);
        lobby = createLobby(mia, slug);
    }

    @AfterEach
    void stopPushService() {
        pushService.stop(0);
    }

    private static String createBrowserKey() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"));
            var point = ((ECPublicKey) generator.generateKeyPair().getPublic()).getW();
            var encodedPoint = new byte[65];
            encodedPoint[0] = 4;
            var coordinates = List.of(point.getAffineX(), point.getAffineY());
            for (var index = 0; index < 2; index++) {
                var bytes = coordinates.get(index).toByteArray();
                var length = Math.min(bytes.length, 32);
                System.arraycopy(bytes, bytes.length - length, encodedPoint, 1 + 32 * (index + 1) - length, length);
            }
            return Base64.getUrlEncoder().withoutPadding().encodeToString(encodedPoint);
        } catch (GeneralSecurityException exception) {
            throw new AssertionError(exception);
        }
    }

    private static Page subscribe(Browser player, String endpoint) {
        return player.callApi(
                "PUT",
                SUBSCRIPTIONS,
                toJson(Map.of("endpoint", endpoint, "publicKey", createBrowserKey(), "authSecret", AUTH_SECRET)));
    }

    private static String createEndpoint() {
        return "https://fcm.googleapis.com/fcm/send/" + UUID.randomUUID();
    }

    /** Subscribes like a browser and then lets the messages end here, because the hub only accepts real services. */
    private void subscribeToTest(Browser player) {
        var endpoint = createEndpoint();
        assertThat(subscribe(player, endpoint).status()).isEqualTo(204);
        jdbc.sql("update lobby.push_subscription set endpoint = :testEndpoint where endpoint = :endpoint")
                .param(
                        "testEndpoint",
                        "http://localhost:" + pushService.getAddress().getPort() + "/" + UUID.randomUUID())
                .param("endpoint", endpoint)
                .update();
    }

    private int countSubscriptions() {
        return jdbc.sql("select count(*) from lobby.push_subscription where user_id = :userId")
                .param("userId", UUID.fromString(jonasUserId))
                .query(Integer.class)
                .single();
    }

    private Page callJonas(Browser caller, JsonNode callersLobby) {
        return caller.callApi("PUT", getPath(callersLobby) + "/calls/" + jonasUserId, null);
    }

    private Optional<JsonNode> findJonasInList() {
        return mia.callApi(getPath(lobby) + "/callable-players")
                .parseJson()
                .valueStream()
                .filter(player -> player.path("userId").asString().equals(jonasUserId))
                .findFirst();
    }

    private void awaitDeliveries(int count) {
        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(() -> assertThat(deliveries).hasSize(count));
    }

    @Test
    void aCallReachesAPlayerWithoutAnOpenPage() {
        assertThat(findJonasInList()).isEmpty();
        assertThat(callJonas(mia, lobby).getCode()).isEqualTo("PLAYER_NOT_AVAILABLE");
        subscribeToTest(jonas);
        assertThat(findJonasInList().orElseThrow().path("online").asBoolean(true))
                .isFalse();

        assertThat(callJonas(mia, lobby).status()).isEqualTo(204);

        awaitDeliveries(1);
        var delivery = deliveries.getFirst();
        assertThat(delivery.headers().getFirst("Content-Encoding")).isEqualTo("aes128gcm");
        assertThat(delivery.headers().getFirst("TTL")).isEqualTo("600");
        assertThat(delivery.headers().getFirst("Topic")).hasSize(32);
        assertThat(new String(delivery.body(), UTF_8))
                .as("the push service cannot read it")
                .doesNotContain("mia", "Test Game");

        assertThat(callJonas(mia, lobby).status()).as("again").isEqualTo(204);
        assertThat(jonas.callApi("POST", getPath(lobby) + "/join", "{}").status())
                .isEqualTo(200);
        assertThat(deliveries).as("only one message").hasSize(1);
    }

    /** Push services refuse messages if the browser subscribed with another key. */
    @Test
    void theHubProvesWhoItIsWithTheKeyThatTheBrowserKnows() {
        var publicKey = jonas.callApi(SUBSCRIPTIONS + "/settings")
                .parseJson()
                .path("publicKey")
                .asString();
        subscribeToTest(jonas);
        callJonas(mia, lobby);
        awaitDeliveries(1);

        var authorization = deliveries.getFirst().headers().getFirst("Authorization");

        assertThat(authorization).startsWith("vapid t=").endsWith(", k=" + publicKey);
        var token = authorization.substring("vapid t=".length(), authorization.indexOf(','));
        var claims = new JsonMapper().readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]));
        assertThat(claims.path("aud").asString())
                .isEqualTo("http://localhost:" + pushService.getAddress().getPort());
        assertThat(claims.path("sub").asString()).isEqualTo(Browser.HUB);
        assertThat(claims.path("exp").asLong())
                .isBetween(
                        clock.instant().getEpochSecond(),
                        clock.instant().plus(Duration.ofDays(1)).getEpochSecond());
    }

    @Test
    void aBrowserThatIsGoneIsForgotten() {
        subscribeToTest(jonas);
        answerOfPushService = 410;

        callJonas(mia, lobby);

        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(() -> assertThat(countSubscriptions()).isZero());
    }

    @Test
    void aProblemOfThePushServiceChangesNothing() {
        subscribeToTest(jonas);
        answerOfPushService = 503;

        callJonas(mia, lobby);

        awaitDeliveries(1);
        assertThat(countSubscriptions()).isEqualTo(1);
    }

    /** Otherwise, one person could make the phone of another one ring all the time with new lobbies. */
    @Test
    void whoeverDeclinesHasPeaceFromTheCallerInAllLobbies() {
        subscribeToTest(jonas);
        callJonas(mia, lobby);
        awaitDeliveries(1);
        jonas.callApi("DELETE", "/api/v1/me/calls/" + getId(lobby), null);
        leaveLobby(mia, lobby);
        lobby = createLobby(mia, slug);

        assertThat(callJonas(mia, lobby).status()).isEqualTo(204);
        assertThat(findJonasInList().orElseThrow().path("call").asString()).isEqualTo("DECLINED");

        var lea = registerPlayer("lea");
        callJonas(lea, createLobby(lea, slug));
        awaitDeliveries(2);
    }

    @Test
    void nobodyIsDisturbedDuringAGame() {
        subscribeToTest(jonas);
        var otherLobby = createLobby(jonas, slug);
        assertThat(findJonasInList()).as("maybe the phone is in the pocket").isPresent();

        setInGame(otherLobby);

        assertThat(findJonasInList()).isEmpty();
        assertThat(callJonas(mia, lobby).getCode()).isEqualTo("PLAYER_NOT_AVAILABLE");
    }

    @Test
    void whoeverIsInvisibleGetsNoMessages() {
        subscribeToTest(jonas);
        jonas.callApi("PUT", "/api/v1/me/online-visibility", "{\"visible\":false}");

        assertThat(findJonasInList()).isEmpty();
        assertThat(callJonas(mia, lobby).getCode()).isEqualTo("PLAYER_NOT_AVAILABLE");
    }

    @Test
    void aBrowserBelongsToWhoeverUsedItLast() {
        var endpoint = createEndpoint();
        subscribe(jonas, endpoint);
        subscribe(jonas, endpoint);
        assertThat(countSubscriptions()).isEqualTo(1);

        mia.callApi("POST", SUBSCRIPTIONS + "/removal", toJson(Map.of("endpoint", endpoint)));
        assertThat(countSubscriptions()).as("not hers to remove").isEqualTo(1);

        subscribe(mia, endpoint);
        assertThat(countSubscriptions()).isZero();
    }

    @Test
    void subscriptionsCanBeRemovedAndGoWithTheAccount() {
        var endpoint = createEndpoint();
        subscribe(jonas, endpoint);
        for (var repetition = 0; repetition < 2; repetition++) {
            assertThat(jonas.callApi("POST", SUBSCRIPTIONS + "/removal", toJson(Map.of("endpoint", endpoint)))
                            .status())
                    .isEqualTo(204);
        }
        assertThat(countSubscriptions()).isZero();

        for (var device = 0; device < 12; device++) subscribe(jonas, createEndpoint());
        assertThat(countSubscriptions()).as("at most").isEqualTo(10);

        jonas.callApi("DELETE", "/api/v1/me", null);
        assertThat(countSubscriptions()).isZero();
    }

    /** The hub would otherwise call whatever somebody enters, also inside of the cluster. */
    @ParameterizedTest
    @ValueSource(
            strings = {
                "http://fcm.googleapis.com/a",
                "https://fcm.googleapis.com:8443/a",
                "https://fcm.googleapis.com@evil.example/a",
                "https://evil.example/fcm.googleapis.com",
                "https://evilfcm.googleapis.com.example/a",
                "https://notfcm.googleapis.com/a",
                "https://localhost/a",
                "https://10.0.0.1/a",
                "file:///etc/passwd",
                "no address",
                ""
            })
    void onlyRealPushServicesAreAccepted(String endpoint) {
        assertThat(subscribe(jonas, endpoint).getCode()).isEqualTo("PUSH_SUBSCRIPTION_INVALID");
        assertThat(countSubscriptions()).isZero();
    }

    @Test
    void allBrowsersAreAcceptedButNoWrongKeys() {
        for (var endpoint : List.of(
                "https://updates.push.services.mozilla.com/wpush/v2/a",
                "https://web.push.apple.com/a",
                "https://db5p.notify.windows.com/w/?token=a")) {
            assertThat(subscribe(jonas, endpoint + UUID.randomUUID()).status())
                    .as(endpoint)
                    .isEqualTo(204);
        }
        for (var keys : List.of(
                Map.of("publicKey", createBrowserKey(), "authSecret", "c2hvcnQ"),
                Map.of("publicKey", "AAAA", "authSecret", AUTH_SECRET),
                Map.of("publicKey", "not base64!", "authSecret", AUTH_SECRET),
                Map.of("authSecret", AUTH_SECRET))) {
            var subscription = new HashMap<String, Object>(keys);
            subscription.put("endpoint", createEndpoint());
            assertThat(jonas.callApi("PUT", SUBSCRIPTIONS, toJson(subscription)).getCode())
                    .isEqualTo("PUSH_SUBSCRIPTION_INVALID");
        }
        assertThat(countSubscriptions()).isEqualTo(3);
    }

    @Test
    void visitorsCannotSubscribe() {
        assertThat(openBrowser().callApi(SUBSCRIPTIONS + "/settings").status()).isEqualTo(401);
    }
}
