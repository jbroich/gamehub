package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.Arrays;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class GameTest extends RegistryTest {

    private static final byte[] PNG = createImage(100, 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n');
    private static final byte[] JPEG = createImage(100, 0xff, 0xd8, 0xff);
    private static final byte[] WEBP = createImage(100, 'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P');

    private static byte[] createImage(int size, int... signature) {
        var image = new byte[size];
        for (var i = 0; i < signature.length; i++) image[i] = (byte) signature[i];
        return image;
    }

    private Browser.Page uploadImage(byte[] image, String contentType) {
        return developer.uploadFile("/api/v1/developer/games/" + slug + "/image", image, contentType);
    }

    private Browser.Page changeDescription(Browser browser, String description) {
        return browser.callApi("PATCH", "/api/v1/developer/games/" + slug, toJson(Map.of("description", description)));
    }

    @Test
    void whoeverCreatesAGameFirstKeepsItsSlug() {
        assertThat(createGame().status()).isEqualTo(201);

        assertThat(createGame().getCode()).isEqualTo("SLUG_TAKEN");
        var game = findOwnGame();
        assertThat(game.path("description").asString()).isEqualTo("A test game");
        assertThat(game.path("versions")).isEmpty();
    }

    @Test
    void aSlugIsGivenAwayOnceEvenAtTheSameTime() {
        var statuses = developer.callInParallel(6, this::createGame);

        assertThat(statuses).containsOnlyOnce(201).containsOnly(201, 409);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "ab", "Quiz", "quiz_battle", "-quiz", "quiz-", "../quiz"})
    void aSlugFollowsTheRulesOfTheManifest(String invalidSlug) {
        slug = invalidSlug;

        assertThat(createGame().getCode()).isEqualTo("SLUG_INVALID");
    }

    @Test
    void theDescriptionChangesWithoutApproval() {
        createGame();
        approveVersion("1.0.0");

        assertThat(changeDescription(developer, "  Now with\nmore <b>fun</b> ").status())
                .isEqualTo(204);

        assertThat(openBrowser()
                        .callApi("/api/v1/games/" + slug)
                        .parseJson()
                        .path("description")
                        .asString())
                .isEqualTo("Now with\nmore <b>fun</b>");
        assertThat(changeDescription(developer, "ä".repeat(500)).status()).isEqualTo(204);
        assertThat(changeDescription(developer, "x".repeat(501)).getCode()).isEqualTo("DESCRIPTION_INVALID");
        assertThat(changeDescription(developer, "a\u0000b").getCode()).isEqualTo("DESCRIPTION_INVALID");
    }

    @Test
    void thePreviewImageIsRecognizedByItsContent() {
        createGame();
        approveVersion("1.0.0");
        var imageAddress = "/api/v1/games/" + slug + "/image";
        assertThat(openBrowser().callApi(imageAddress).status()).isEqualTo(404);

        for (var image :
                Map.of("image/png", PNG, "image/jpeg", JPEG, "image/webp", WEBP).entrySet()) {
            assertThat(uploadImage(image.getValue(), "image/png").status()).isEqualTo(204);
            var download = openBrowser().callApi(imageAddress);
            assertThat(download.response().headers().firstValue("Content-Type")).contains(image.getKey());
            assertThat(download.response().headers().firstValue("X-Content-Type-Options"))
                    .contains("nosniff");
        }
        assertThat(openBrowser()
                        .callApi("/api/v1/games/" + slug)
                        .parseJson()
                        .path("hasImage")
                        .asBoolean())
                .isTrue();
    }

    @Test
    void otherFilesAreNoPreviewImages() {
        createGame();

        assertThat(uploadImage("<svg onload='alert(1)'/>".getBytes(), "image/png")
                        .getCode())
                .isEqualTo("IMAGE_INVALID");
        assertThat(uploadImage(new byte[0], "image/png").getCode()).isEqualTo("IMAGE_INVALID");
        assertThat(uploadImage(Arrays.copyOf(PNG, 1024 * 1024 + 1), "image/png").getCode())
                .isEqualTo("IMAGE_INVALID");
        // The hub has to read the rest as well, otherwise the browser only sees a lost connection.
        assertThat(uploadImage(Arrays.copyOf(PNG, 8 * 1024 * 1024), "image/png").getCode())
                .isEqualTo("IMAGE_INVALID");
        assertThat(uploadImage(Arrays.copyOf(PNG, 1024 * 1024), "image/png").status())
                .isEqualTo(204);
    }

    @Test
    void onlyDeveloperAndAdminSeeTheImageOfAnUnpublishedGame() {
        createGame();
        uploadImage(PNG, "image/png");
        var imageAddress = "/api/v1/games/" + slug + "/image";

        assertThat(developer.callApi(imageAddress).status()).isEqualTo(200);
        assertThat(admin.callApi(imageAddress).status()).isEqualTo(200);
        assertThat(openBrowser().callApi(imageAddress).status()).isEqualTo(404);
        assertThat(openBrowser().login("mia").callApi(imageAddress).status()).isEqualTo(404);
    }

    @Test
    void theDeveloperIsNamedWithTheCurrentDisplayName() {
        createGame();
        approveVersion("1.0.0");
        submitVersion("1.1.0");
        developer.callApi("PATCH", "/api/v1/me", toJson(Map.of("displayName", "Dana the Developer")));

        var gameInCatalog = openBrowser().callApi("/api/v1/games/" + slug).parseJson();
        assertThat(gameInCatalog.path("developerName").asString()).isEqualTo("Dana the Developer");
        assertThat(findOwnGame().path("developerName").asString()).isEqualTo("Dana the Developer");
        assertThat(admin.callApi("/api/v1/admin/versions?status=SUBMITTED")
                        .parseJson()
                        .valueStream()
                        .filter(submitted -> submitted.path("slug").asString().equals(slug))
                        .map(submitted -> submitted.path("developerName").asString()))
                .containsExactly("Dana the Developer");
    }

    @Test
    void theCatalogIsPublicAndSortedByName() {
        createGame();
        approveVersion("1.0.0");

        var catalog = openBrowser().callApi("/api/v1/games").parseJson();

        var names =
                catalog.valueStream().map(game -> game.path("name").asString()).toList();
        assertThat(names).contains("Test Game 1.0.0").isSortedAccordingTo(String.CASE_INSENSITIVE_ORDER);
    }
}
