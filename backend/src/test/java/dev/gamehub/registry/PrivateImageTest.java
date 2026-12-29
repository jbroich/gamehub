package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.TokenRegistryStub;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Developers let the account of the hub read their package, see ADR 033. */
class PrivateImageTest extends RegistryTest {

    @Autowired
    private GameDirectory gameDirectory;

    @BeforeEach
    void createGameForTheTest() {
        assertThat(createGame().status()).isEqualTo(201);
    }

    private JsonNode submitImage(String repository, String version) {
        var answer = submitFromTokenRegistry(TokenRegistryStub.NAME, repository, version);
        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        return answer.parseJson();
    }

    private JsonNode approveImage(String repository, String version) {
        var submittedVersion = submitImage(repository, version);
        assertThat(approve(submittedVersion).status()).isEqualTo(204);
        return submittedVersion;
    }

    private void allowAutomaticUpdates() {
        var answer = admin.callApi(
                "PUT", "/api/v1/admin/games/" + slug + "/automatic-updates", toJson(Map.of("enabled", true)));
        assertThat(answer.status()).isEqualTo(204);
    }

    private void makeImageUnreadable(JsonNode version) {
        jdbc.sql("""
                        update registry.game_version set image_reference = replace(image_reference, 'shared', 'private')
                        where id = :versionId""")
                .param("versionId", UUID.fromString(version.path("id").asString()))
                .update();
    }

    @Test
    void theHubFindsAnImageThatItsLoginMayRead() {
        var privateVersion = submitImage("shared", "1.0.0");
        var publicVersion = submitImage("public", "2.0.0");

        assertThat(privateVersion.path("hasPrivateImage").asBoolean()).isTrue();
        assertThat(publicVersion.path("hasPrivateImage").asBoolean()).isFalse();
        assertThat(findOwnGame().path("versions")).containsExactlyInAnyOrder(privateVersion, publicVersion);
    }

    @Test
    void theAdminSeesThatAnImageIsPrivate() {
        var submittedVersion = submitImage("shared", "1.0.0");

        var versions = admin.callApi("/api/v1/admin/versions?status=SUBMITTED").parseJson();

        assertThat(versions.valueStream().map(reviewedVersion -> reviewedVersion.path("version")))
                .contains(submittedVersion);
    }

    @Test
    void anInstanceLearnsWhetherItNeedsTheLogin() {
        var privateVersionId =
                UUID.fromString(submitImage("shared", "1.0.0").path("id").asString());
        var publicVersionId =
                UUID.fromString(submitImage("public", "2.0.0").path("id").asString());

        assertThat(gameDirectory.getInstanceRequirements(privateVersionId).hasPrivateImage())
                .isTrue();
        assertThat(gameDirectory.getInstanceRequirements(publicVersionId).hasPrivateImage())
                .isFalse();
    }

    @Test
    void anImageThatTheLoginMayNotReadIsRefused() {
        var answer = submitFromTokenRegistry(TokenRegistryStub.NAME, "private", "1.0.0");

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.body()).contains("the hub may not read it");
    }

    /** Otherwise, everybody would have to wait for somebody to renew it. */
    @Test
    void aPublicImageDoesNotDependOnTheLogin() {
        var answer = submitFromTokenRegistry(TokenRegistryStub.NAME_WITH_EXPIRED_LOGIN, "public", "1.0.0");

        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        assertThat(answer.parseJson().path("hasPrivateImage").asBoolean()).isFalse();
    }

    @Test
    void anExpiredLoginIsNotTheFaultOfTheDeveloper() {
        var answer = submitFromTokenRegistry(TokenRegistryStub.NAME_WITH_EXPIRED_LOGIN, "shared", "1.0.0");

        assertThat(answer.status()).isEqualTo(503);
        assertThat(answer.getCode()).isEqualTo("IMAGE_REGISTRY_UNAVAILABLE");
    }

    /** It could belong to somebody else who also let the hub read it. */
    @Test
    void anotherPrivateImageNeedsAnApprovalInSpiteOfAutomaticUpdates() {
        approveImage("public", "1.0.0");
        allowAutomaticUpdates();

        var submittedVersion = submitImage("shared-by-somebody", "2.0.0");

        assertThat(submittedVersion.path("status").asString()).isEqualTo("SUBMITTED");
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(approve(submittedVersion).status()).isEqualTo(204);
        assertThat(findPlayableVersion()).isEqualTo("2.0.0");
    }

    @Test
    void aFirstPrivateImageNeedsAnApprovalInSpiteOfAutomaticUpdates() {
        allowAutomaticUpdates();

        assertThat(submitImage("shared", "1.0.0").path("status").asString()).isEqualTo("SUBMITTED");
    }

    @Test
    void aKnownPrivatePackageNeedsNoFurtherApproval() {
        approveImage("shared", "1.0.0");
        allowAutomaticUpdates();

        submitImage("shared", "2.0.0");

        assertThat(findPlayableVersion()).isEqualTo("2.0.0");
    }

    @Test
    void aWithdrawalFallsBackToAPrivateImage() {
        approveImage("shared", "1.0.0");
        approveImage("public", "2.0.0");

        assertThat(withdrawAsDeveloper("2.0.0").status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    @Test
    void aWithdrawalSkipsAPrivateImageThatTheHubMayNoLongerRead() {
        approveImage("public", "1.0.0");
        var unreadableVersion = approveImage("shared", "2.0.0");
        approveImage("public", "3.0.0");
        makeImageUnreadable(unreadableVersion);

        assertThat(withdrawAsDeveloper("3.0.0").status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    /** Its instances would not use the login, so the hub must not say that the image is there. */
    @Test
    void aWithdrawalSkipsAnImageThatIsNoLongerPublic() {
        approveImage("public", "1.0.0");
        var version = approveImage("shared", "2.0.0");
        approveImage("public", "3.0.0");
        jdbc.sql("update registry.game_version set private_image = false where id = :versionId")
                .param("versionId", UUID.fromString(version.path("id").asString()))
                .update();

        assertThat(withdrawAsDeveloper("3.0.0").status()).isEqualTo(204);

        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }
}
