package dev.gamehub.session.gameapi;

import com.networknt.schema.Error;
import com.networknt.schema.Schema;
import com.networknt.schema.SchemaLocation;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import dev.gamehub.platform.ProblemException;
import dev.gamehub.platform.VisibleText;
import dev.gamehub.session.lifecycle.GameResult;
import dev.gamehub.session.lifecycle.PlayerResult;
import dev.gamehub.session.ticket.OneTimeCode;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads what games send. Checks it against the contract itself and not against rules of our own, so that both cannot
 * differ. Everything that does not match is refused with {@code REQUEST_INVALID}.
 */
@Component
class GameApiRequests {

    private static final String CONTRACT_FILE = "contracts/game-api/v1.openapi.yaml";

    /** As in the contract. */
    private static final int MAX_ROUNDS = 1000;

    /** Only a name for the schema library. It does not load anything from there. */
    private static final String CONTRACT_ADDRESS = "https://gamehub.dev/" + CONTRACT_FILE;

    private final GameApiProperties properties;
    private final JsonMapper jsonMapper;
    private final Schema ticketSchema;
    private final Map<String, Schema> resultSchemasByOutcome;
    private final Schema roundSchema;

    GameApiRequests(GameApiProperties properties, JsonMapper jsonMapper) throws IOException {
        this.properties = properties;
        this.jsonMapper = jsonMapper;
        var contract = new ClassPathResource(CONTRACT_FILE).getContentAsString(StandardCharsets.UTF_8);
        var schemaRegistry = SchemaRegistry.withDefaultDialect(
                SpecificationVersion.DRAFT_2020_12, builder -> builder.schemas(Map.of(CONTRACT_ADDRESS, contract)));
        ticketSchema = getSchema(schemaRegistry, "TicketRedemption");
        resultSchemasByOutcome = Map.of(
                "COMPLETED", getSchema(schemaRegistry, "CompletedResult"),
                "ROUNDS_COMPLETED", getSchema(schemaRegistry, "RoundsCompletedResult"),
                "ABORTED", getSchema(schemaRegistry, "AbortedResult"));
        roundSchema = getSchema(schemaRegistry, "RoundResult");
    }

    private static Schema getSchema(SchemaRegistry schemaRegistry, String name) {
        return schemaRegistry.getSchema(SchemaLocation.of(CONTRACT_ADDRESS + "#/components/schemas/" + name));
    }

    OneTimeCode readOneTimeCode(HttpServletRequest request) throws IOException {
        var content = readJson(request);
        requireValid(ticketSchema, content);
        return new OneTimeCode(content.path("ticket").asString());
    }

    GameResult readResult(HttpServletRequest request) throws IOException {
        var content = readJson(request);
        var outcome = content.path("outcome").asString("");
        // The contract allows one of two schemas. Errors of the wrong one would only confuse the developer.
        var resultSchema = resultSchemasByOutcome.get(outcome);
        if (resultSchema == null) {
            throw createRequestInvalid("outcome: must be COMPLETED, ROUNDS_COMPLETED or ABORTED");
        }
        requireValid(resultSchema, content);
        return switch (outcome) {
            case "COMPLETED" -> new GameResult.Completed(parsePlayerResults(content.path("players")));
            case "ROUNDS_COMPLETED" -> new GameResult.RoundsCompleted();
            default ->
                new GameResult.Aborted(
                        VisibleText.removeInvisible(content.path("reason").asString()));
        };
    }

    int parseRoundNumber(String round) {
        // At most four digits, so that every number fits.
        var number = round.matches("[0-9]{1,4}") ? Integer.parseInt(round) : 0;
        if (number < 1 || number > MAX_ROUNDS) {
            throw createRequestInvalid("round: must be a number from 1 to " + MAX_ROUNDS);
        }
        return number;
    }

    Map<String, PlayerResult> readRoundResult(HttpServletRequest request) throws IOException {
        var content = readJson(request);
        requireValid(roundSchema, content);
        return parsePlayerResults(content.path("players"));
    }

    private static Map<String, PlayerResult> parsePlayerResults(JsonNode players) {
        var resultsByPlayerId = new HashMap<String, PlayerResult>();
        for (var player : players) {
            var playerId = player.path("playerId").asString();
            var score = player.path("score");
            var placement = player.path("placement");
            // The contract has no upper limit, but nobody needs a placement beyond two billion.
            if (!placement.canConvertToInt()) throw createRequestInvalid("placement: is too large");
            var result = new PlayerResult(
                    placement.asInt(),
                    score.isMissingNode() ? null : score.asLong(),
                    player.path("finished").asBoolean(true),
                    player.path("achievements")
                            .valueStream()
                            .map(JsonNode::asString)
                            .collect(Collectors.toUnmodifiableSet()));
            if (resultsByPlayerId.put(playerId, result) != null) {
                throw GameApiProblems.createResultInvalid("Player " + playerId + " appears more than once.");
            }
        }
        return resultsByPlayerId;
    }

    private JsonNode readJson(HttpServletRequest request) throws IOException {
        if (!isJson(request.getContentType())) throw createRequestInvalid("The content type must be application/json.");
        var maxBytes = Math.toIntExact(properties.maxRequestSize().toBytes());
        // One byte more is enough to notice that the request is too large.
        var body = request.getInputStream().readNBytes(maxBytes + 1);
        if (body.length > maxBytes) throw createRequestInvalid("The request must not exceed " + maxBytes + " bytes.");
        try {
            return jsonMapper.readTree(body);
        } catch (JacksonException exception) {
            // Without its message, which could contain a one-time code.
            throw createRequestInvalid("The request is not valid JSON.");
        }
    }

    private static boolean isJson(String contentType) {
        try {
            return contentType != null
                    && MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(contentType));
        } catch (InvalidMediaTypeException exception) {
            return false;
        }
    }

    private static void requireValid(Schema schema, JsonNode content) {
        if (hasTooLargeNumber(content)) throw createRequestInvalid("Numbers must fit into 64 bits.");
        var errors = schema.validate(
                content,
                executionContext ->
                        executionContext.executionConfig(configuration -> configuration.locale(Locale.ENGLISH)));
        if (errors.isEmpty()) return;
        throw createRequestInvalid(
                errors.stream().map(GameApiRequests::describeError).distinct().collect(Collectors.joining(", ")));
    }

    /** The schema library fails with numbers beyond the range of a long. */
    private static boolean hasTooLargeNumber(JsonNode content) {
        if (content.isNumber()) return !content.canConvertToLong();
        return content.valueStream().anyMatch(GameApiRequests::hasTooLargeNumber);
    }

    /** For example {@code players[0].placement: must have a minimum value of 1}. */
    private static String describeError(Error error) {
        var location = error.getInstanceLocation()
                .toString()
                .replaceAll("/([0-9]+)", "[$1]")
                .replace('/', '.')
                .replaceFirst("^\\.", "");
        return location.isEmpty() ? error.getMessage() : location + ": " + error.getMessage();
    }

    private static ProblemException createRequestInvalid(String detail) {
        return new ProblemException(HttpStatus.BAD_REQUEST, "REQUEST_INVALID", "Request is not valid", detail);
    }
}
