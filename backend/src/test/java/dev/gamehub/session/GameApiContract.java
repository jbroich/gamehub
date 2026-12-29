package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.networknt.schema.InputFormat;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SchemaRegistryConfig;
import com.networknt.schema.SpecificationVersion;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/** Compares calls of the Game API with the contract. The implementation has no part in it. */
final class GameApiContract {

    private static final String ADDRESS = "https://contract.test/v1.openapi.yaml";
    private static final String TEXT = readContract();
    private static final JsonNode CONTRACT = new YAMLMapper().readTree(TEXT);
    private static final SchemaRegistry SCHEMAS = SchemaRegistry.withDefaultDialect(
            SpecificationVersion.DRAFT_2020_12,
            builder -> builder.schemas(Map.of(ADDRESS, TEXT))
                    // Otherwise a wrong date would go unnoticed.
                    .schemaRegistryConfig(SchemaRegistryConfig.builder()
                            .formatAssertionsEnabled(true)
                            .build()));

    private GameApiContract() {}

    private static String readContract() {
        try {
            return Files.readString(Path.of("../contracts/game-api/v1.openapi.yaml"));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }

    static List<String> findOperations() {
        return CONTRACT.path("paths")
                .propertyStream()
                .flatMap(path -> path.getValue().propertyNames().stream()
                        .map(method -> method.toUpperCase() + " " + path.getKey()))
                .toList();
    }

    /** Any round is good enough for calls that are about something else. */
    static String createPath(String operation) {
        return operation.split(" ")[1].replace("{round}", "1");
    }

    private static String createPointer(String operation) {
        var methodAndPath = operation.split(" ");
        return "/paths/" + escape(methodAndPath[1]) + "/" + methodAndPath[0].toLowerCase();
    }

    /** Slashes separate the parts of a JSON pointer. */
    private static String escape(String part) {
        return part.replace("~", "~0").replace("/", "~1");
    }

    /** @param operation for example {@code GET /session} */
    static void assertAnswerMatches(String operation, int status, String contentType, String body) {
        var pointer = createPointer(operation) + "/responses/" + status;
        var answer = CONTRACT.at(pointer);
        assertThat(answer.isMissingNode())
                .as("%s does not define status %s: %s", operation, status, body)
                .isFalse();
        if (answer.has("$ref")) {
            pointer = answer.path("$ref").asString().substring(1);
            answer = CONTRACT.at(pointer);
        }
        var content = answer.path("content");
        if (content.isEmpty()) {
            assertThat(body).as("no content is defined").isEmpty();
            return;
        }
        var mediaType = content.propertyNames().iterator().next();
        assertThat(contentType).as("content type of %s", operation).startsWith(mediaType);
        assertThat(findErrors(pointer + "/content/" + escape(mediaType) + "/schema", body))
                .as("%s answers %s with %s", operation, status, body)
                .isEmpty();
        // Not part of the schema, but the texts and examples say it.
        if (status >= 400) {
            assertThat(new YAMLMapper().readTree(body).path("status").asInt()).isEqualTo(status);
            assertThat(findCodes(answer))
                    .contains(new YAMLMapper().readTree(body).path("code").asString());
        }
    }

    /** The codes in the examples of an answer. */
    private static List<String> findCodes(JsonNode answer) {
        return answer.findValues("examples").stream()
                .flatMap(JsonNode::valueStream)
                .map(example -> example.has("$ref")
                        ? CONTRACT.at(example.path("$ref").asString().substring(1))
                        : example)
                .map(example -> example.path("value").path("code").asString())
                .toList();
    }

    static List<String> findRequestErrors(String operation, String body) {
        var pointer = createPointer(operation) + "/requestBody";
        if (CONTRACT.at(pointer).isMissingNode()) return List.of();
        return findErrors(pointer + "/content/application~1json/schema", body);
    }

    private static List<String> findErrors(String schemaPointer, String body) {
        var address = ADDRESS + "#" + schemaPointer;
        return SCHEMAS.getSchema(SchemaLocation.of(address)).validate(body, InputFormat.JSON).stream()
                .map(Object::toString)
                .toList();
    }
}
