package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class OwnershipTest extends RegistryTest {

    private record Call(String method, String path, String body) {}

    private List<Call> createDeveloperCalls() {
        var gamePath = "/api/v1/developer/games/" + slug;
        return List.of(
                new Call("PATCH", gamePath, toJson(Map.of("description", "Hacked"))),
                new Call("POST", gamePath + "/versions", toJson(createManifest("6.6.6"))),
                new Call("POST", gamePath + "/versions/1.0.0/withdraw", null));
    }

    private List<Call> createAdminCalls(String versionId) {
        return List.of(
                new Call("GET", "/api/v1/admin/versions?status=SUBMITTED", null),
                new Call("GET", "/api/v1/admin/games", null),
                new Call("POST", "/api/v1/admin/versions/" + versionId + "/approve", null),
                new Call("POST", "/api/v1/admin/versions/" + versionId + "/reject", toJson(Map.of("reason", "No"))),
                new Call("POST", "/api/v1/admin/versions/" + versionId + "/withdraw", null),
                new Call("PUT", "/api/v1/admin/games/" + slug + "/status", toJson(Map.of("status", "DISABLED"))));
    }

    private static Browser.Page send(Browser browser, Call call) {
        return browser.callApi(call.method(), call.path(), call.body());
    }

    private Browser loginAsNewDeveloper(String username) {
        openBrowserWithNewAccount(username);
        KEYCLOAK.grantRole(username, "DEVELOPER");
        return openBrowser().login(username, "correct horse");
    }

    @Test
    void developersCannotTouchTheGamesOfOthers() {
        createGame();
        approveVersion("1.0.0");
        var otherDeveloper = loginAsNewDeveloper("other-" + slug.substring(5));

        for (var call : createDeveloperCalls()) {
            var answer = send(otherDeveloper, call);
            assertThat(answer.status()).as(call.toString()).isEqualTo(403);
            assertThat(answer.getCode()).isEqualTo("NOT_YOUR_GAME");
        }
        assertThat(otherDeveloper
                        .uploadFile("/api/v1/developer/games/" + slug + "/image", new byte[10], "image/png")
                        .getCode())
                .isEqualTo("NOT_YOUR_GAME");
        assertThat(otherDeveloper.callApi("/api/v1/developer/games").parseJson())
                .isEmpty();
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(findOwnGame().path("description").asString()).isEqualTo("A test game");
    }

    @Test
    void playersAreNoDevelopers() {
        createGame();
        var player = openBrowser().login("mia");

        for (var call : createDeveloperCalls()) {
            assertThat(send(player, call).getCode()).as(call.toString()).isEqualTo("ACCESS_DENIED");
        }
        assertThat(player.callApi("/api/v1/developer/games").status()).isEqualTo(403);
        assertThat(player.callApi("POST", "/api/v1/developer/games", toJson(Map.of("slug", "mine", "description", "")))
                        .status())
                .isEqualTo(403);
    }

    @Test
    void onlyAdminsReview() {
        createGame();
        var versionId = submitVersion("1.0.0").path("id").asString();

        for (var call : createAdminCalls(versionId)) {
            assertThat(send(developer, call).getCode()).as(call.toString()).isEqualTo("ACCESS_DENIED");
        }
        assertThat(findOwnGame().path("versions").path(0).path("status").asString())
                .isEqualTo("SUBMITTED");
    }

    @Test
    void visitorsSeeNothing() {
        createGame();
        var visitor = openBrowser();

        approveVersion("1.0.0");
        for (var path : List.of("", "/" + slug, "/" + slug + "/image", "/does-not-exist")) {
            var answer = visitor.callApi("/api/v1/games" + path);
            assertThat(answer.status()).as(path).isEqualTo(401);
            assertThat(answer.body()).as(path).doesNotContain(slug);
        }
        assertThat(visitor.callApi("/api/v1/developer/games").status()).isEqualTo(401);
        assertThat(visitor.callApi("/api/v1/admin/games").status()).isEqualTo(401);
    }

    @Test
    void aGameOutlivesTheAccountOfItsDeveloper() {
        var username = "leaver-" + slug.substring(5);
        developer = loginAsNewDeveloper(username);
        createGame();
        approveVersion("1.0.0");
        var laterVersion = submitVersion("1.1.0");
        jdbc.sql("update registry.game set automatic_updates = true where slug = :slug")
                .param("slug", slug)
                .update();

        assertThat(developer.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(approve(laterVersion).status()).isEqualTo(204);
        // The same person with a new profile is somebody else.
        developer = openBrowser().login(username, "correct horse");
        assertThat(submit(createManifest("2.0.0")).getCode()).isEqualTo("NOT_YOUR_GAME");
        assertThat(findRemainingReferences()).isZero();
        assertThat(hasAutomaticUpdates())
                .as("nobody vouches for new images anymore")
                .isFalse();
        assertThat(admin.callApi("/api/v1/games/" + slug).parseJson().has("developerName"))
                .isFalse();
    }

    private boolean hasAutomaticUpdates() {
        return jdbc.sql("select automatic_updates from registry.game where slug = :slug")
                .param("slug", slug)
                .query(Boolean.class)
                .single();
    }

    /** Nothing in the registry may still point to someone without an account. */
    private int findRemainingReferences() {
        return jdbc.sql("""
                        select count(*) from (
                            select owner_user_id as user_id from registry.game
                            union all select submitted_by from registry.game_version
                            union all select reviewed_by from registry.game_version) as reference
                        where user_id is not null
                            and user_id not in (select id from user_account.app_user)""").query(Integer.class).single();
    }

    @Test
    void whoeverLosesTheRoleKeepsTheGameButCannotChangeIt() {
        var username = "paused-" + slug.substring(5);
        developer = loginAsNewDeveloper(username);
        createGame();
        approveVersion("1.0.0");

        KEYCLOAK.revokeRole(username, "DEVELOPER");
        clock.advance(java.time.Duration.ofSeconds(61));
        assertThat(developer.callApi("/api/v1/developer/games").status()).isEqualTo(403);
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");

        KEYCLOAK.grantRole(username, "DEVELOPER");
        clock.advance(java.time.Duration.ofSeconds(61));
        assertThat(findOwnGame().path("slug").asString()).isEqualTo(slug);
    }
}
