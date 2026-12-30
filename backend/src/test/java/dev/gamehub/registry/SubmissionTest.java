package dev.gamehub.registry;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import dev.gamehub.support.ImageRegistryContainer;
import dev.gamehub.support.TokenRegistryStub;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class SubmissionTest extends RegistryTest {

    private static List<String> findInvalidFields(Browser.Page answer) {
        var fields = new ArrayList<String>();
        answer.parseJson()
                .path("errors")
                .forEach(error -> fields.add(error.path("field").asString()));
        return fields;
    }

    @Test
    void aValidManifestWaitsForApproval() {
        createGame();
        var digest = IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "first", "amd64", "arm64");

        var answer = submit(createManifest("1.0.0"));

        assertThat(answer.status()).as(answer.body()).isEqualTo(201);
        var version = answer.parseJson();
        assertThat(version.path("status").asString()).isEqualTo("SUBMITTED");
        assertThat(version.path("name").asString()).isEqualTo("Test Game 1.0.0");
        assertThat(version.path("imageDigest").asString()).isEqualTo(digest);
        assertThat(version.path("cpuMillis").asInt()).isEqualTo(250);
        assertThat(version.path("memoryMib").asInt()).isEqualTo(256);
        assertThat(findOwnGame().path("versions")).hasSize(1).first().isEqualTo(version);
        assertThat(findPlayableVersion()).as("not in the catalog yet").isEmpty();
    }

    @Test
    void allErrorsAreReportedAtOnce() {
        createGame();
        var manifest = createManifest("1.0.0");
        manifest.remove("name");
        manifest.put("port", 80);
        manifest.put("maxPlayer", 8);
        manifest.put("id", "another-game");
        manifest.put("image", "evil.example.com/dev/game:1.0.0");
        manifest.put("minPlayers", 9);
        manifest.put("resources", Map.of("cpu", "2000m", "memory", "1024Mi"));

        var answer = submit(manifest);

        assertThat(answer.status()).isEqualTo(400);
        assertThat(answer.getCode()).isEqualTo("MANIFEST_INVALID");
        assertThat(findInvalidFields(answer))
                .containsExactlyInAnyOrder(
                        "name", "port", "maxPlayer", "id", "image", "minPlayers", "resources.cpu", "resources.memory");
        assertThat(findOwnGame().path("versions")).isEmpty();
    }

    private static Map<String, Object> createAchievement(String id, String name) {
        return Map.of("id", id, "name", name, "description", "Answer every question correctly");
    }

    @Test
    void aVersionCanHaveAchievements() {
        createGame();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "first", "amd64", "arm64");
        var manifest = createManifest("1.0.0");
        manifest.put(
                "achievements",
                List.of(createAchievement("z-first", "Know-it-all"), createAchievement("a-second", "Lucky")));

        var version = submit(manifest).parseJson();

        assertThat(version.path("achievements")
                        .valueStream()
                        .map(achievement -> achievement.path("id").asString()))
                .containsExactly("z-first", "a-second");
        assertThat(version.path("achievements").path(0).path("name").asString()).isEqualTo("Know-it-all");
        assertThat(findOwnGame().path("versions").path(0)).isEqualTo(version);
    }

    @Test
    void onlyAGameThatSaysSoLetsPlayersJoinLate() {
        createGame();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "first", "amd64", "arm64");
        IMAGE_REGISTRY.pushImage("dev/" + slug, "2.0.0", "second", "amd64", "arm64");
        var manifestWithLateJoin = createManifest("2.0.0");
        manifestWithLateJoin.put("lateJoin", true);

        assertThat(submit(createManifest("1.0.0")).parseJson().path("lateJoin").asBoolean(true))
                .isFalse();
        assertThat(submit(manifestWithLateJoin).parseJson().path("lateJoin").asBoolean())
                .isTrue();
    }

    @Test
    void mistakesInAchievementsAreNamed() {
        createGame();
        var manifest = createManifest("1.0.0");
        manifest.put(
                "achievements",
                List.of(
                        createAchievement("all-correct", "Know-it-all"),
                        createAchievement("all-correct", "Again"),
                        createAchievement("invisible", "\u200B"),
                        createAchievement("With Spaces", "Spaces")));

        assertThat(findInvalidFields(submit(manifest)))
                .containsExactlyInAnyOrder("achievements.1.id", "achievements.2.name", "achievements.3.id");
    }

    static Stream<Arguments> invalidManifests() {
        return Stream.of(
                Arguments.of("contractVersion", "2"),
                Arguments.of("version", "1.0"),
                Arguments.of("image", ImageRegistryContainer.NAME + "/dev/game"),
                Arguments.of("image", "localhost:5432/dev/game:1.0.0"),
                Arguments.of("image", "169.254.169.254/dev/game:1.0.0"),
                Arguments.of("maxPlayers", 99_999_999_999L),
                Arguments.of("maxPlayers", new BigDecimal("1e30")),
                Arguments.of("minPlayers", new BigDecimal("-1e30")),
                Arguments.of("port", new BigDecimal("1e30")),
                Arguments.of("minPlayers", 2.5),
                Arguments.of("achievements", "all-correct"),
                Arguments.of("lateJoin", "yes"),
                Arguments.of(
                        "achievements",
                        IntStream.rangeClosed(1, 11)
                                .mapToObj(number -> createAchievement("number-" + number, "Number " + number))
                                .toList()),
                Arguments.of("name", "Quiz\u0000Battle"),
                Arguments.of("name", "Quiz\u202eelttaB"),
                Arguments.of("name", "\u200b"),
                Arguments.of("name", "\u200d"),
                Arguments.of("maxSessionDurationMinutes", 241),
                Arguments.of("resources", "much"));
    }

    @ParameterizedTest
    @MethodSource("invalidManifests")
    void anInvalidFieldIsNamed(String field, Object content) {
        createGame();
        var manifest = createManifest("1.0.0");
        manifest.put(field, content);

        assertThat(findInvalidFields(submit(manifest))).containsExactly(field);
    }

    @ParameterizedTest
    @MethodSource("contentThatIsNoManifest")
    void anythingButAnObjectIsRefused(String content) {
        createGame();

        var answer = developer.callApi("POST", "/api/v1/developer/games/" + slug + "/versions", content);

        assertThat(answer.status()).isEqualTo(400);
    }

    static Stream<String> contentThatIsNoManifest() {
        return Stream.of("[]", "null", "\"text\"", "{");
    }

    @Test
    void theExactLimitsAreAllowed() {
        createGame();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "large", "amd64", "arm64");
        var manifest = createManifest("1.0.0");
        manifest.put("resources", Map.of("cpu", "1000m", "memory", "512Mi"));

        assertThat(submit(manifest).status()).isEqualTo(201);
    }

    @Test
    void movingTheTagLaterChangesNothing() {
        createGame();
        var submittedDigest = submitVersion("1.0.0").path("imageDigest").asString();

        var movedDigest = IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "other content", "amd64", "arm64");

        assertThat(movedDigest).isNotEqualTo(submittedDigest);
        assertThat(findOwnGame().path("versions").path(0).path("imageDigest").asString())
                .isEqualTo(submittedDigest);
    }

    @Test
    void anImageForOnlyOneArchitectureIsRefused() {
        createGame();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "amd", "amd64");
        IMAGE_REGISTRY.pushSingleImage("dev/" + slug, "2.0.0", "arm64");

        var withIndex = submit(createManifest("1.0.0"));
        var withoutIndex = submit(createManifest("2.0.0"));

        assertThat(findInvalidFields(withIndex)).containsExactly("image");
        assertThat(withIndex.body()).contains("linux/arm64");
        assertThat(findInvalidFields(withoutIndex)).containsExactly("image");
        assertThat(withoutIndex.body()).contains("linux/amd64");
    }

    @Test
    void anImageThatDoesNotExistIsRefused() {
        createGame();

        var answer = submit(createManifest("1.0.0"));

        assertThat(answer.status()).isEqualTo(400);
        assertThat(findInvalidFields(answer)).containsExactly("image");
    }

    @Test
    void aRegistryThatDoesNotAnswerIsNotTheFaultOfTheDeveloper() {
        createGame();
        var manifest = createManifest("1.0.0");
        manifest.put("image", "down.example.test/dev/game:1.0.0");

        var answer = submit(manifest);

        assertThat(answer.status()).isEqualTo(503);
        assertThat(answer.getCode()).isEqualTo("IMAGE_REGISTRY_UNAVAILABLE");
    }

    private Browser.Page submitFromTokenRegistry(String repository) {
        return submitFromTokenRegistry(TokenRegistryStub.NAME, repository, "1.0.0");
    }

    @Test
    void registriesThatRequireATokenWork() {
        createGame();

        assertThat(submitFromTokenRegistry("busy").getCode()).isEqualTo("IMAGE_REGISTRY_UNAVAILABLE");
        assertThat(findInvalidFields(submitFromTokenRegistry("private"))).containsExactly("image");
        assertThat(submitFromTokenRegistry("single").body())
                .contains("does not support linux/arm64")
                .doesNotContain("amd64");
        assertThat(submitFromTokenRegistry("public").status()).isEqualTo(201);
    }

    @Test
    void everySubmissionNeedsANewVersion() {
        createGame();
        submitVersion("1.0.0");

        assertThat(findInvalidFields(submit(createManifest("1.0.0")))).containsExactly("version");
    }

    @Test
    void theSameVersionTwiceAtTheSameTimeIsStoredOnce() {
        createGame();
        IMAGE_REGISTRY.pushImage("dev/" + slug, "1.0.0", "twice", "amd64", "arm64");

        var statuses = developer.callInParallel(6, () -> submit(createManifest("1.0.0")));

        assertThat(statuses).containsOnlyOnce(201).containsOnly(201, 400);
        assertThat(findOwnGame().path("versions")).hasSize(1);
    }

    @Test
    void aGameThatDoesNotExistIsNotFound() {
        assertThat(submit(createManifest("1.0.0")).getCode()).isEqualTo("GAME_NOT_FOUND");
    }
}
