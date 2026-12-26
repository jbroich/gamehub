package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

class ReviewTest extends RegistryTest {

    private String findStatusOf(String version) {
        for (var candidate : findOwnGame().path("versions")) {
            if (candidate.path("version").asString().equals(version)) {
                return candidate.path("status").asString();
            }
        }
        throw new AssertionError("No version " + version);
    }

    private int reject(JsonNode version, String reason) {
        return admin.callApi(
                        "POST",
                        "/api/v1/admin/versions/" + version.path("id").asString() + "/reject",
                        toJson(Map.of("reason", reason)))
                .status();
    }

    private void setGameStatus(String status) {
        var answer = admin.callApi("PUT", "/api/v1/admin/games/" + slug + "/status", toJson(Map.of("status", status)));
        assertThat(answer.status()).isEqualTo(204);
    }

    @Test
    void anApprovedVersionIsInTheCatalogRightAway() {
        createGame();
        var submittedVersion = submitVersion("1.0.0");
        var submittedVersions = admin.callApi("/api/v1/admin/versions?status=SUBMITTED");
        assertThat(submittedVersions.body())
                .contains(submittedVersion.path("id").asString());

        assertThat(approve(submittedVersion).status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(findStatusOf("1.0.0")).isEqualTo("APPROVED");
        assertThat(admin.callApi("/api/v1/admin/versions?status=SUBMITTED").body())
                .doesNotContain(submittedVersion.path("id").asString());
    }

    @Test
    void theVersionApprovedLastIsPlayed() {
        createGame();
        var hotfix = submitVersion("1.0.1");
        approveVersion("2.0.0");
        assertThat(findPlayableVersion()).isEqualTo("2.0.0");

        approve(hotfix);

        assertThat(findPlayableVersion()).isEqualTo("1.0.1");
    }

    @Test
    void aRejectedVersionShowsTheReasonToItsDeveloper() {
        createGame();
        var submittedVersion = submitVersion("1.0.0");

        assertThat(reject(submittedVersion, "Does not start")).isEqualTo(204);

        var rejectedVersion = findOwnGame().path("versions").path(0);
        assertThat(rejectedVersion.path("status").asString()).isEqualTo("REJECTED");
        assertThat(rejectedVersion.path("reviewNote").asString()).isEqualTo("Does not start");
        assertThat(findPlayableVersion()).isEmpty();
        assertThat(approve(submittedVersion).getCode()).isEqualTo("VERSION_STATUS_CONFLICT");
    }

    @Test
    void anEmojiInAReasonCountsAsOneCharacter() {
        createGame();

        assertThat(reject(submitVersion("1.0.0"), "🎲".repeat(500))).isEqualTo(204);
        assertThat(reject(submitVersion("2.0.0"), "🎲".repeat(501))).isEqualTo(400);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "  ", "a\u0000b"})
    void aRejectionNeedsAReason(String reason) {
        createGame();

        assertThat(reject(submitVersion("1.0.0"), reason)).isEqualTo(400);
        assertThat(findStatusOf("1.0.0")).isEqualTo("SUBMITTED");
    }

    @Test
    void onlyOneOfTwoReviewsAtTheSameTimeCounts() {
        createGame();
        var submittedVersion = submitVersion("1.0.0");

        var statuses = admin.callInParallel(6, () -> approve(submittedVersion));

        assertThat(statuses).containsOnlyOnce(204).containsOnly(204, 409);
    }

    @Test
    void approvalsAtTheSameTimeLeaveOneVersionToPlay() {
        createGame();
        var first = submitVersion("1.0.0");
        var second = submitVersion("2.0.0");
        var order = new AtomicInteger();

        var statuses = admin.callInParallel(2, () -> approve(order.getAndIncrement() == 0 ? first : second));

        assertThat(statuses).containsOnly(204);
        assertThat(findPlayableVersion()).isIn("1.0.0", "2.0.0");
    }

    @Test
    void withdrawingAVersionBringsBackThePreviousOne() {
        createGame();
        approveVersion("1.0.0");
        approveVersion("1.1.0");

        assertThat(withdrawAsDeveloper("1.1.0").status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(findStatusOf("1.1.0")).isEqualTo("RETIRED");
        assertThat(withdrawAsDeveloper("1.1.0").getCode()).isEqualTo("VERSION_STATUS_CONFLICT");
    }

    @Test
    void aPreviousVersionWithoutItsImageIsSkipped() {
        createGame();
        approveVersion("1.0.0");
        var deletedVersion = approveVersion("1.1.0");
        approveVersion("1.2.0");
        IMAGE_REGISTRY.deleteImage(
                "dev/" + slug, deletedVersion.path("imageDigest").asString());

        withdrawAsDeveloper("1.2.0");

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    @Test
    void withdrawalsAtTheSameTimeNeverActivateAVersionWithoutItsImage() {
        for (var round = 0; round < 5; round++) {
            slug = "race-" + UUID.randomUUID().toString().substring(0, 8);
            createGame();
            var deletedVersion = approveVersion("1.0.0");
            approveVersion("1.1.0");
            approveVersion("1.2.0");
            IMAGE_REGISTRY.deleteImage(
                    "dev/" + slug, deletedVersion.path("imageDigest").asString());
            var versionsToWithdraw = new ConcurrentLinkedQueue<>(List.of("1.1.0", "1.2.0"));

            var statuses = developer.callInParallel(2, () -> withdrawAsDeveloper(versionsToWithdraw.remove()));

            assertThat(statuses).containsOnly(204);
            assertThat(findPlayableVersion()).isEmpty();
        }
    }

    @Test
    void aVersionFromARegistryThatIsNoLongerAllowedDoesNotComeBack() {
        createGame();
        var version = approveVersion("1.0.0");
        approveVersion("1.1.0");
        jdbc.sql("update registry.game_version set image_reference = 'removed.example.test/dev/game:1' where id = :id")
                .param("id", UUID.fromString(version.path("id").asString()))
                .update();

        withdrawAsDeveloper("1.1.0");

        assertThat(findPlayableVersion()).isEmpty();
    }

    @Test
    void aMovedTagDoesNotPreventGoingBack() {
        createGame();
        approveVersion("1.0.0");
        approveVersion("1.1.0");
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "moved", "amd64", "arm64");

        withdrawAsDeveloper("1.1.0");

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    @Test
    void aRegistryThatDoesNotAnswerDoesNotKeepABrokenVersionAlive() {
        createGame();
        approveVersion("1.0.0");
        approveVersion("1.1.0");

        IMAGE_REGISTRY
                .getDockerClient()
                .pauseContainerCmd(IMAGE_REGISTRY.getContainerId())
                .exec();
        try {
            assertThat(withdrawAsDeveloper("1.1.0").status()).isEqualTo(204);
        } finally {
            IMAGE_REGISTRY
                    .getDockerClient()
                    .unpauseContainerCmd(IMAGE_REGISTRY.getContainerId())
                    .exec();
        }

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    @Test
    void withoutAnotherVersionTheGameLeavesTheCatalog() {
        createGame();
        var version = approveVersion("1.0.0");

        var answer = admin.callApi(
                "POST", "/api/v1/admin/versions/" + version.path("id").asString() + "/withdraw", null);

        assertThat(answer.status()).isEqualTo(204);
        assertThat(findPlayableVersion()).isEmpty();
        approveVersion("1.0.1");
        assertThat(findPlayableVersion()).isEqualTo("1.0.1");
    }

    @Test
    void withdrawingAnOldVersionDoesNotChangeWhatIsPlayed() {
        createGame();
        approveVersion("1.0.0");
        approveVersion("1.1.0");

        withdrawAsDeveloper("1.0.0");

        assertThat(findPlayableVersion()).isEqualTo("1.1.0");
        withdrawAsDeveloper("1.1.0");
        assertThat(findPlayableVersion()).isEmpty();
    }

    @Test
    void aSubmittedVersionCannotBeWithdrawn() {
        createGame();
        submitVersion("1.0.0");

        assertThat(withdrawAsDeveloper("1.0.0").getCode()).isEqualTo("VERSION_STATUS_CONFLICT");
        assertThat(withdrawAsDeveloper("9.9.9").getCode()).isEqualTo("VERSION_NOT_FOUND");
    }

    @Test
    void aDisabledGameIsHiddenUntilItIsEnabledAgain() {
        createGame();
        approveVersion("1.0.0");

        setGameStatus("DISABLED");
        assertThat(findPlayableVersion()).isEmpty();
        assertThat(openBrowser().callApi("/api/v1/games").body()).doesNotContain(slug);
        assertThat(findOwnGame().path("status").asString()).isEqualTo("DISABLED");
        assertThat(admin.callApi("/api/v1/admin/games").body()).contains(slug);

        setGameStatus("ACTIVE");
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }
}
