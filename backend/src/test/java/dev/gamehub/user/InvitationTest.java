package dev.gamehub.user;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.HubTest;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

class InvitationTest extends HubTest {

    private static final String PASSWORD = "correct horse";

    @Autowired
    private LoggingSystem loggingSystem;

    private JsonNode createInvitation() {
        return createInvitation("PLAYER");
    }

    private JsonNode createInvitation(String role) {
        return createInvitation(role, false);
    }

    private JsonNode createGroupInvitation() {
        return createInvitation("PLAYER", true);
    }

    private JsonNode createInvitation(String role, boolean isForGroup) {
        var answer = openBrowser().login("admin").callApi("POST", "/api/v1/admin/invitations", """
                {"role":"%s","forGroup":%s}""".formatted(
                        role, isForGroup));
        assertThat(answer.status()).isEqualTo(201);
        return answer.parseJson();
    }

    private Browser.Page redeem(String code, String username, String password) {
        return openBrowser().callApi("POST", "/api/v1/invitations/redeem", """
                {"code":"%s","username":"%s","password":"%s"}""".formatted(code, username, password));
    }

    private Browser.Page check(String code) {
        return openBrowser().callApi("POST", "/api/v1/invitations/check", """
                {"code":"%s"}""".formatted(code));
    }

    private static String getCodeOf(JsonNode newInvitation) {
        return newInvitation.path("code").asString();
    }

    @Test
    void whoeverIsInvitedChoosesNameAndPasswordAndCanPlay() {
        var code = getCodeOf(createInvitation());
        assertThat(check(code).status()).isEqualTo(204);

        assertThat(redeem(code, "lena", PASSWORD).status()).isEqualTo(204);

        var me = openBrowser().login("lena", PASSWORD).callApi("/api/v1/me").parseJson();
        assertThat(me.path("displayName").asString()).isEqualTo("lena");
        assertThat(me.path("roles").toString()).isEqualTo("[\"PLAYER\"]");
        assertThat(KEYCLOAK.findUser("lena").properties())
                .extracting(Map.Entry::getKey)
                .contains("username")
                .doesNotContain("email", "firstName", "lastName", "attributes");
    }

    @ParameterizedTest
    @CsvSource({"DEVELOPER, DEVELOPER;PLAYER", "ADMIN, ADMIN;DEVELOPER;PLAYER"})
    void theNewAccountHasTheRoleOfTheInvitation(String invitedRole, String expectedRoles) {
        var username = "new-" + invitedRole.toLowerCase(Locale.ROOT);
        var invitation = createInvitation(invitedRole);
        assertThat(invitation.path("invitation").path("role").asString()).isEqualTo(invitedRole);

        assertThat(redeem(getCodeOf(invitation), username, PASSWORD).status()).isEqualTo(204);

        var me = openBrowser().login(username, PASSWORD).callApi("/api/v1/me").parseJson();
        assertThat(me.path("roles").valueStream().map(JsonNode::asString))
                .containsExactlyInAnyOrder(expectedRoles.split(";"));
    }

    @Test
    void severalPeopleUseAnInvitationForAGroup() {
        var invitation = createGroupInvitation();
        var code = getCodeOf(invitation);

        for (var username : List.of("group-anna", "group-ben", "group-cem")) {
            assertThat(redeem(code, username, PASSWORD).status()).isEqualTo(204);
            assertThat(openBrowser()
                            .login(username, PASSWORD)
                            .callApi("/api/v1/me")
                            .parseJson()
                            .path("roles")
                            .toString())
                    .isEqualTo("[\"PLAYER\"]");
        }

        assertThat(check(code).status()).isEqualTo(204);
        var openInvitation = findOpenInvitation(getIdOf(invitation));
        assertThat(openInvitation.path("useCount").asInt()).isEqualTo(3);
        assertThat(openInvitation.path("maxUses").asInt()).isEqualTo(20);
    }

    /** Also if everybody enters their name at the same moment. */
    @Test
    void aGroupHasALimit() {
        var invitation = createGroupInvitation();
        var code = getCodeOf(invitation);
        leaveUses(invitation, 2);
        var number = new AtomicInteger();

        var statuses =
                openBrowser().callInParallel(6, () -> redeem(code, "full-" + number.incrementAndGet(), PASSWORD));

        assertThat(statuses).containsOnly(204, 404);
        assertThat(statuses.stream().filter(status -> status == 204)).hasSize(2);
        assertThat(check(code).getCode()).isEqualTo("INVITATION_INVALID");
        assertThat(findOpenInvitations()).doesNotContain(getIdOf(invitation));
    }

    @Test
    void aRefusedNameDoesNotUseUpAPlaceInTheGroup() {
        var invitation = createGroupInvitation();
        leaveUses(invitation, 1);

        assertThat(redeem(getCodeOf(invitation), "mia", PASSWORD).getCode()).isEqualTo("USERNAME_TAKEN");

        assertThat(redeem(getCodeOf(invitation), "last-place", PASSWORD).status())
                .isEqualTo(204);
    }

    @Test
    void anInvitationForAGroupExpiresAfterAQuarterOfAnHour() {
        var code = getCodeOf(createGroupInvitation());
        clock.advance(Duration.ofMinutes(14));
        assertThat(check(code).status()).isEqualTo(204);

        clock.advance(Duration.ofMinutes(1));

        assertThat(check(code).getCode()).isEqualTo("INVITATION_INVALID");
        assertThat(redeem(code, "late-group", PASSWORD).getCode()).isEqualTo("INVITATION_INVALID");
    }

    @Test
    void anInvitationForAGroupCanBeRevokedAfterSomebodyUsedIt() {
        var invitation = createGroupInvitation();
        redeem(getCodeOf(invitation), "early-group", PASSWORD);

        assertThat(revoke(invitation).status()).isEqualTo(204);

        assertThat(redeem(getCodeOf(invitation), "unwanted-group", PASSWORD).getCode())
                .isEqualTo("INVITATION_INVALID");
    }

    /** Such a link gets around too easily. */
    @Test
    void aGroupNeverBecomesAdmin() {
        var answer = openBrowser().login("admin").callApi("POST", "/api/v1/admin/invitations", """
                {"role":"ADMIN","forGroup":true}""");

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.getCode()).isEqualTo("NO_ADMINS_IN_GROUPS");
    }

    private void leaveUses(JsonNode newInvitation, int count) {
        jdbc.sql("update user_account.invitation set use_count = max_uses - :count where id = :id::uuid")
                .param("count", count)
                .param("id", getIdOf(newInvitation))
                .update();
    }

    private JsonNode findOpenInvitation(String invitationId) {
        var openInvitations = openBrowser()
                .login("admin")
                .callApi("/api/v1/admin/invitations")
                .parseJson();
        for (var invitation : openInvitations) {
            if (invitation.path("id").asString().equals(invitationId)) return invitation;
        }
        throw new AssertionError("Not open: " + invitationId);
    }

    /** Whoever is invited must not be able to choose. */
    @Test
    void theInvitedPersonCannotAskForMore() {
        var code = getCodeOf(createInvitation());

        openBrowser().callApi("POST", "/api/v1/invitations/redeem", """
                {"code":"%s","username":"greedy","password":"%s","role":"ADMIN"}""".formatted(code, PASSWORD));

        var greedy = openBrowser().login("greedy", PASSWORD);
        assertThat(greedy.callApi("/api/v1/me").parseJson().path("roles").toString())
                .isEqualTo("[\"PLAYER\"]");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"role\":null}", "{\"role\":\"OWNER\"}"})
    void anInvitationNeedsAKnownRole(String request) {
        var answer = openBrowser().login("admin").callApi("POST", "/api/v1/admin/invitations", request);

        assertThat(answer.status()).isEqualTo(400);
    }

    /** Somebody may look for an error with more detailed logs. */
    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void notEvenDetailedLogsContainThePassword(CapturedOutput output) {
        var code = getCodeOf(createInvitation());
        var password = "very secret horse";
        loggingSystem.setLogLevel("org.springframework.web", LogLevel.TRACE);
        try {
            assertThat(redeem(code, "watched", password).status()).isEqualTo(204);
        } finally {
            loggingSystem.setLogLevel("org.springframework.web", null);
        }

        assertThat(output.getAll())
                .contains("Credential[hidden]")
                .doesNotContain(password, code, "gamehub-accounts-local");
    }

    @Test
    void anInvitationIsOnlyForOnePerson() {
        var code = getCodeOf(createInvitation());
        redeem(code, "first-guest", PASSWORD);

        assertThat(check(code).getCode()).isEqualTo("INVITATION_INVALID");
        assertThat(redeem(code, "second-guest", PASSWORD).getCode()).isEqualTo("INVITATION_INVALID");
        assertThat(KEYCLOAK.findUser("second-guest").isMissingNode()).isTrue();
    }

    @Test
    void severalAttemptsAtTheSameTimeCreateOneAccount() {
        var code = getCodeOf(createInvitation());
        var number = new AtomicInteger();

        var statuses =
                openBrowser().callInParallel(6, () -> redeem(code, "crowd-" + number.incrementAndGet(), PASSWORD));

        assertThat(statuses).containsOnlyOnce(204).containsOnly(204, 404);
    }

    @ParameterizedTest
    @CsvSource({
        "ab, correct horse, USERNAME_INVALID",
        "a<b>c, correct horse, USERNAME_INVALID",
        "'', correct horse, USERNAME_INVALID",
        "mia, correct horse, USERNAME_TAKEN",
        "MIA, correct horse, USERNAME_TAKEN",
        "careless, short, PASSWORD_INVALID",
        "careless, '', PASSWORD_INVALID",
        "careless, careless, PASSWORD_INVALID"
    })
    void aRefusedNameOrPasswordDoesNotUseUpTheInvitation(String username, String password, String expectedCode) {
        var code = getCodeOf(createInvitation());

        assertThat(redeem(code, username, password).getCode()).isEqualTo(expectedCode);

        assertThat(check(code).status()).isEqualTo(204);
        assertThat(KEYCLOAK.findUser("careless").isMissingNode()).isTrue();
    }

    @Test
    void anOutageOfKeycloakDoesNotUseUpTheInvitation() {
        var code = getCodeOf(createInvitation());

        KEYCLOAK.pause();
        try {
            assertThat(redeem(code, "patient", PASSWORD).getCode()).isEqualTo("LOGIN_SERVICE_UNAVAILABLE");
        } finally {
            KEYCLOAK.unpause();
        }

        assertThat(check(code).status()).isEqualTo(204);
    }

    @Test
    void anInvitationExpiresAfterAWeek() {
        var invitation = createInvitation();
        clock.advance(Duration.ofDays(7));

        assertThat(check(getCodeOf(invitation)).getCode()).isEqualTo("INVITATION_INVALID");
        assertThat(redeem(getCodeOf(invitation), "too-late", PASSWORD).getCode())
                .isEqualTo("INVITATION_INVALID");
        assertThat(findOpenInvitations()).doesNotContain(getIdOf(invitation));
    }

    @Test
    void anAdminSeesOpenInvitationsAndCanRevokeThem() {
        var invitation = createInvitation();
        assertThat(findOpenInvitations())
                .contains(getIdOf(invitation))
                .as("the code cannot be found out later")
                .doesNotContain(getCodeOf(invitation));

        assertThat(revoke(invitation).status()).isEqualTo(204);

        assertThat(findOpenInvitations()).doesNotContain(getIdOf(invitation));
        assertThat(redeem(getCodeOf(invitation), "unwanted", PASSWORD).getCode())
                .isEqualTo("INVITATION_INVALID");
    }

    /** Otherwise the admin would think that there is no account. */
    @Test
    void revokingAUsedInvitationIsRefused() {
        var invitation = createInvitation();
        redeem(getCodeOf(invitation), "faster", PASSWORD);

        assertThat(revoke(invitation).getCode()).isEqualTo("INVITATION_NOT_FOUND");
    }

    @Test
    void theDatabaseDoesNotContainTheCode() {
        var code = getCodeOf(createInvitation());

        var rows = jdbc.sql("select invitation::text from user_account.invitation")
                .query(String.class)
                .list();

        assertThat(rows).isNotEmpty().noneMatch(row -> row.contains(code));
    }

    @Test
    void onlyAdminsHandleInvitations() {
        var invitationPath = "/api/v1/admin/invitations";
        var onePath = invitationPath + "/00000000-0000-0000-0000-000000000000";
        var player = openBrowser().login("mia");
        var stranger = openBrowser();

        assertThat(player.callApi(invitationPath).status()).isEqualTo(403);
        var forAnAdmin = "{\"role\":\"ADMIN\"}";
        assertThat(player.callApi("POST", invitationPath, forAnAdmin).status()).isEqualTo(403);
        assertThat(openBrowser()
                        .login("dev")
                        .callApi("POST", invitationPath, forAnAdmin)
                        .status())
                .isEqualTo(403);
        assertThat(player.callApi("DELETE", onePath, null).status()).isEqualTo(403);
        assertThat(stranger.callApi(invitationPath).status()).isEqualTo(401);
        assertThat(stranger.callApi("POST", invitationPath, null).status()).isIn(401, 403);
        assertThat(stranger.callApi("DELETE", onePath, null).status()).isIn(401, 403);
    }

    @Test
    void onlyThePageOfTheHubCanRedeemAnInvitation() {
        var code = getCodeOf(createInvitation());

        var answer = openBrowser()
                .callApi(
                        "POST",
                        "/api/v1/invitations/redeem",
                        """
                        {"code":"%s","username":"foreign","password":"correct horse"}""".formatted(code),
                        Map.of("Origin", "https://gs-1.play.example.test"));

        assertThat(answer.getCode()).isEqualTo("ORIGIN_NOT_ALLOWED");
        assertThat(check(code).status()).isEqualTo(204);
    }

    private String findOpenInvitations() {
        return openBrowser().login("admin").callApi("/api/v1/admin/invitations").body();
    }

    private Browser.Page revoke(JsonNode newInvitation) {
        return openBrowser()
                .login("admin")
                .callApi("DELETE", "/api/v1/admin/invitations/" + getIdOf(newInvitation), null);
    }

    private static String getIdOf(JsonNode newInvitation) {
        return newInvitation.path("invitation").path("id").asString();
    }
}
