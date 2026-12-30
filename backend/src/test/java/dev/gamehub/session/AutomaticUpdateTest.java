package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.ImageRegistryContainer;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Developers push a new image under the same tag, and the next session plays it. */
class AutomaticUpdateTest extends SessionTest {

    private Browser.Page changeAutomaticUpdates(Browser player, boolean enabled) {
        return player.callApi(
                "PUT", "/api/v1/admin/games/" + slug + "/automatic-updates", toJson(Map.of("enabled", enabled)));
    }

    private JsonNode createLobbyWithUpdates() {
        var lobby = createReadyLobby(mia, jonas);
        assertThat(changeAutomaticUpdates(admin, true).status()).isEqualTo(204);
        return lobby;
    }

    /** Everything stays as it is, except for what is behind the tag 1.0.0. Returns the digest. */
    private String pushNewImage(String content) {
        return IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", content, "amd64", "arm64");
    }

    /** Starts a game and ends it, so that the lobby can start the next one. Returns the digest that it played. */
    private String play(JsonNode lobby) {
        var sessionId = startGame(mia, lobby);
        var digest = findDigestOfSession(sessionId);
        assertThat(requestCancel(mia, sessionId).status()).isEqualTo(204);
        setReady(jonas, lobby, true);
        return digest;
    }

    private String findDigestOfSession(String sessionId) {
        return jdbc.sql("""
                        select version.image_digest from session.game_session session
                        join registry.game_version version on version.id = session.game_version_id
                        where session.id = :sessionId""")
                .param("sessionId", UUID.fromString(sessionId))
                .query(String.class)
                .single();
    }

    private String findUpdateProblem() {
        return findOwnGame().path("updateProblem").asString("");
    }

    private int countVersions() {
        return findOwnGame().path("versions").size();
    }

    @Test
    void theNextSessionPlaysTheNewImage() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);

        var newDigest = pushNewImage("improved");

        assertThat(play(lobby)).isEqualTo(newDigest).isNotEqualTo(firstDigest);
        assertThat(findPlayableVersion())
                .isEqualTo("1.0.0+" + newDigest.substring("sha256:".length()).substring(0, 12));
        assertThat(findOwnGame().path("versions").path(0).path("status").asString())
                .isEqualTo("APPROVED");
    }

    @Test
    void anUpdateKeepsTheAchievementsAndWhetherPlayersCanJoinLate() {
        var lobby = createLobbyWithUpdates();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "2.0.0", "2.0.0", "amd64", "arm64");
        var manifest = createManifest("2.0.0");
        manifest.put("achievements", List.of(Map.of("id", "lucky", "name", "Lucky", "description", "Be lucky")));
        manifest.put("lateJoin", true);
        var submittedVersion = submit(manifest).parseJson();

        var newDigest = IMAGE_REGISTRY.pushImage("dev/" + slug, "2.0.0", "improved", "amd64", "arm64");

        assertThat(play(lobby)).isEqualTo(newDigest);
        assertThat(findOwnGame().path("versions").path(0).path("achievements"))
                .hasSize(1)
                .isEqualTo(submittedVersion.path("achievements"));
        assertThat(findOwnGame().path("versions").path(0).path("lateJoin").asBoolean())
                .isTrue();
    }

    @Test
    void aRunningSessionKeepsItsImage() {
        var lobby = createLobbyWithUpdates();
        var runningSessionId = startRunningGame(mia, lobby);
        var firstDigest = findDigestOfSession(runningSessionId);
        var lea = registerPlayer("lea");
        var otherLobby = createLobby(lea, slug);
        var tom = registerPlayer("tom");
        joinLobby(tom, otherLobby);
        setReady(tom, otherLobby, true);

        var newDigest = pushNewImage("improved");
        var newSessionId = startGame(lea, otherLobby);

        assertThat(findDigestOfSession(newSessionId)).isEqualTo(newDigest);
        assertThat(findDigestOfSession(runningSessionId)).isEqualTo(firstDigest);
    }

    @Test
    void withoutPermissionANewImageChangesNothing() {
        var lobby = createReadyLobby(mia, jonas);
        var firstDigest = play(lobby);
        pushNewImage("improved");

        assertThat(play(lobby)).isEqualTo(firstDigest);

        changeAutomaticUpdates(admin, true);
        changeAutomaticUpdates(admin, false);
        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(countVersions()).isEqualTo(1);
    }

    @Test
    void theSameImageIsNoNewVersion() {
        var lobby = createLobbyWithUpdates();

        play(lobby);
        play(lobby);

        assertThat(countVersions()).isEqualTo(1);
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    /** A simple docker build on a laptop only supports the processor of that laptop. */
    @Test
    void anUnusableImageLeavesTheOldOneAndTellsTheDeveloper() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);
        IMAGE_REGISTRY.pushSingleImage("dev/" + slug, "1.0.0", "amd64");

        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(findUpdateProblem()).isEqualTo("PLATFORM_MISSING");

        var newDigest = pushNewImage("for all platforms");
        assertThat(play(lobby)).isEqualTo(newDigest);
        assertThat(findUpdateProblem()).isEmpty();
    }

    @Test
    void withoutTheImageRegistryTheGameStillStarts() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);
        jdbc.sql("""
                        update registry.game_version set image_reference = 'down.example.test/dev/game:1.0.0'
                        where image_digest = :digest and image_reference like :ownImages""")
                .param("digest", firstDigest)
                .param("ownImages", ImageRegistryContainer.NAME + "/dev/" + slug + ":%")
                .update();

        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(findUpdateProblem()).as("says nothing about the image").isEmpty();
    }

    @Test
    void aDeletedTagIsAProblem() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);
        IMAGE_REGISTRY.deleteImage("dev/" + slug, firstDigest);

        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(findUpdateProblem()).isEqualTo("IMAGE_MISSING");
    }

    @Test
    void aWithdrawnUpdateDoesNotComeBack() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);
        pushNewImage("broken");
        play(lobby);

        assertThat(withdrawAsDeveloper(findPlayableVersion().replace("+", "%2B"))
                        .status())
                .isEqualTo(204);

        assertThat(play(lobby)).isEqualTo(firstDigest);
        var repairedDigest = pushNewImage("repaired");
        assertThat(play(lobby)).isEqualTo(repairedDigest);
    }

    /** Both versions use the same tag, as with "latest". */
    @Test
    void aWithdrawnImageDoesNotComeBackThroughAnotherVersion() {
        var lobby = createLobbyWithUpdates();
        var firstDigest = play(lobby);
        pushNewImage("broken");
        var manifest = createManifest("1.1.0");
        manifest.put("image", ImageRegistryContainer.NAME + "/dev/" + slug + ":1.0.0");
        assertThat(submit(manifest).status()).isEqualTo(201);

        withdrawAsDeveloper("1.1.0");

        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
    }

    @Test
    void goingBackToAnEarlierImageUsesItsVersionAgain() {
        var lobby = createLobbyWithUpdates();
        // The content is the same as when the version was submitted.
        var firstDigest = play(lobby);
        pushNewImage("improved");
        play(lobby);

        pushNewImage("1.0.0");

        assertThat(play(lobby)).isEqualTo(firstDigest);
        assertThat(findPlayableVersion()).isEqualTo("1.0.0");
        assertThat(countVersions()).isEqualTo(2);
    }

    /** For everything that is in the manifest, such as the number of players. */
    @Test
    void aNewVersionNeedsNoApprovalEither() {
        createLobbyWithUpdates();
        submitVersion("2.0.0");
        assertThat(findPlayableVersion()).isEqualTo("2.0.0");

        changeAutomaticUpdates(admin, false);
        submitVersion("3.0.0");
        assertThat(findPlayableVersion()).isEqualTo("2.0.0");
    }

    @Test
    void lobbiesThatStartTogetherCreateOneVersion() {
        var lobby = createLobbyWithUpdates();
        var lea = registerPlayer("lea");
        var otherLobby = createLobby(lea, slug);
        var tom = registerPlayer("tom");
        joinLobby(tom, otherLobby);
        setReady(tom, otherLobby, true);
        pushNewImage("improved");

        var statuses = sendTogether(List.of(() -> requestStart(mia, lobby), () -> requestStart(lea, otherLobby)));

        assertThat(statuses).containsOnly(202);
        assertThat(countVersions()).isEqualTo(2);
    }

    @Test
    void onlyAdminsMayAllowUpdates() {
        createReadyLobby(mia, jonas);

        assertThat(changeAutomaticUpdates(developer, true).status()).isEqualTo(403);
        assertThat(changeAutomaticUpdates(mia, true).status()).isEqualTo(403);
        assertThat(changeAutomaticUpdates(openBrowser(), true).status()).isIn(401, 403);

        assertThat(findOwnGame().path("automaticUpdates").asBoolean()).isFalse();
    }

    @Test
    void onlyTheHostMakesTheHubLookForAnUpdate() {
        var lobby = createLobbyWithUpdates();
        pushNewImage("improved");

        assertThat(requestStart(jonas, lobby).getCode()).isEqualTo("NOT_THE_HOST");

        assertThat(countVersions()).isEqualTo(1);
    }
}
