package dev.gamehub.user;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

/** Admins see all accounts and change what they may do. */
class AccountTest extends HubTest {

    private static final String PASSWORD = "correct horse";

    private Browser admin;
    private String username;

    @BeforeEach
    void createAccount() {
        username = "acc-" + UUID.randomUUID().toString().substring(0, 8);
        KEYCLOAK.createUser(username, PASSWORD);
        admin = openBrowser().login("admin");
    }

    private JsonNode findAccount(String wantedUsername) {
        for (var account : admin.callApi("/api/v1/admin/accounts").parseJson()) {
            if (account.path("username").asString().equals(wantedUsername)) return account;
        }
        throw new AssertionError("No account " + wantedUsername);
    }

    private static Browser.Page changeRole(Browser browser, String username, String role) {
        return browser.callApi("PUT", "/api/v1/admin/accounts/" + username + "/role", """
                {"role":"%s"}""".formatted(role));
    }

    private List<String> getRoles(Browser player) {
        return player.callApi("/api/v1/me")
                .parseJson()
                .path("roles")
                .valueStream()
                .map(JsonNode::asString)
                .toList();
    }

    @Test
    void adminsSeeEveryAccountWithItsRole() {
        assertThat(findAccount("dev").path("role").asString()).isEqualTo("DEVELOPER");
        var ownAccount = findAccount("admin");
        assertThat(ownAccount.path("role").asString()).isEqualTo("ADMIN");
        assertThat(ownAccount.path("you").asBoolean()).isTrue();

        var account = findAccount(username);
        assertThat(account.path("role").asString()).isEqualTo("PLAYER");
        assertThat(account.path("enabled").asBoolean()).isTrue();
        assertThat(account.path("you").asBoolean()).isFalse();
        assertThat(account.has("displayName")).as("has never logged in").isFalse();

        openBrowser().login(username, PASSWORD);
        assertThat(findAccount(username).path("displayName").asString()).isEqualTo(username);
    }

    @Test
    void nothingAboutTheAccountsInKeycloakGetsOut() {
        assertThat(findAccount(username).propertyNames())
                .containsOnly("username", "role", "enabled", "you")
                .doesNotContain("id", "keycloakSubject");
    }

    /** Also for players who are logged in, as soon as their token has to be renewed. */
    @Test
    void aNewRoleAppliesWithinAMinute() {
        var player = openBrowser().login(username, PASSWORD);

        for (var step : List.of("DEVELOPER", "ADMIN", "DEVELOPER", "PLAYER", "ADMIN", "PLAYER")) {
            assertThat(changeRole(admin, username, step).status()).isEqualTo(204);
            clock.advance(Duration.ofMinutes(1));

            assertThat(findAccount(username).path("role").asString()).isEqualTo(step);
            assertThat(getRoles(player))
                    .containsExactlyInAnyOrderElementsOf(
                            switch (step) {
                                case "ADMIN" -> List.of("PLAYER", "DEVELOPER", "ADMIN");
                                case "DEVELOPER" -> List.of("PLAYER", "DEVELOPER");
                                default -> List.of("PLAYER");
                            });
        }
    }

    @Test
    void theSameRoleAgainChangesNothing() {
        changeRole(admin, username, "DEVELOPER");

        assertThat(changeRole(admin, username, "DEVELOPER").status()).isEqualTo(204);

        assertThat(findAccount(username).path("role").asString()).isEqualTo("DEVELOPER");
    }

    /** For example because somebody only gave the role ADMIN in Keycloak. */
    @Test
    void anUnusualCombinationIsPutRight() {
        KEYCLOAK.grantRole(username, "ADMIN");
        assertThat(findAccount(username).path("role").asString()).isEqualTo("ADMIN");

        changeRole(admin, username, "ADMIN");

        assertThat(getRoles(openBrowser().login(username, PASSWORD)))
                .containsExactlyInAnyOrder("PLAYER", "DEVELOPER", "ADMIN");
    }

    /** Otherwise, the last admin could lock everybody out. */
    @Test
    void nobodyChangesTheirOwnRole() {
        for (var ownUsername : List.of("admin", "ADMIN")) {
            var answer = changeRole(admin, ownUsername, "PLAYER");
            assertThat(answer.status()).isEqualTo(409);
            assertThat(answer.getCode()).isEqualTo("OWN_ROLE");
        }

        assertThat(findAccount("admin").path("role").asString()).isEqualTo("ADMIN");
    }

    @ParameterizedTest
    @ValueSource(strings = {"nobody-here", "acc", "*", "a%26max=1", "..%2f..%2fclients"})
    void anUnknownAccountIsNotFound(String unknownUsername) {
        assertThat(changeRole(admin, unknownUsername, "ADMIN").status()).isBetween(400, 404);

        assertThat(findAccount(username).path("role").asString()).isEqualTo("PLAYER");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"role\":null}", "{\"role\":\"OWNER\"}"})
    void aRoleThatDoesNotExistIsRefused(String request) {
        var answer = admin.callApi("PUT", "/api/v1/admin/accounts/" + username + "/role", request);

        assertThat(answer.status()).isEqualTo(400);
    }

    @Test
    void anOutageOfKeycloakIsReported() {
        KEYCLOAK.pause();
        try {
            assertThat(changeRole(admin, username, "ADMIN").getCode()).isEqualTo("LOGIN_SERVICE_UNAVAILABLE");
        } finally {
            KEYCLOAK.unpause();
        }

        assertThat(findAccount(username).path("role").asString()).isEqualTo("PLAYER");
    }

    @Test
    void onlyAdminsManageAccounts() {
        var player = openBrowser().login(username, PASSWORD);
        for (var browser : List.of(player, openBrowser().login("dev"))) {
            assertThat(browser.callApi("/api/v1/admin/accounts").status()).isEqualTo(403);
            assertThat(changeRole(browser, username, "ADMIN").status()).isEqualTo(403);
        }
        var stranger = openBrowser();
        assertThat(stranger.callApi("/api/v1/admin/accounts").status()).isEqualTo(401);
        assertThat(changeRole(stranger, username, "ADMIN").status()).isIn(401, 403);

        assertThat(findAccount(username).path("role").asString()).isEqualTo("PLAYER");
    }
}
