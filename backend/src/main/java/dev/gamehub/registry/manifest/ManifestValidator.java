package dev.gamehub.registry.manifest;

import com.networknt.schema.Error;
import com.networknt.schema.Schema;
import com.networknt.schema.SchemaRegistry;
import com.networknt.schema.SpecificationVersion;
import dev.gamehub.platform.InvalidField;
import dev.gamehub.platform.VisibleText;
import dev.gamehub.registry.image.ImageReference;
import dev.gamehub.registry.image.RegistryProperties;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import tools.jackson.databind.node.StringNode;

/** Checks manifests against the contract and the limits of the platform. */
@Component
public class ManifestValidator {

    private final RegistryProperties properties;
    private final Schema manifestSchema;
    private final Schema slugSchema;

    ManifestValidator(RegistryProperties properties, JsonMapper jsonMapper) throws IOException {
        this.properties = properties;
        var schemaRegistry = SchemaRegistry.withDefaultDialect(SpecificationVersion.DRAFT_2020_12);
        try (InputStream schemaFile =
                new ClassPathResource("contracts/game-manifest/v1.schema.json").getInputStream()) {
            var schemaContent = jsonMapper.readTree(schemaFile);
            manifestSchema = schemaRegistry.getSchema(schemaContent);
            slugSchema =
                    schemaRegistry.getSchema(schemaContent.path("properties").path("id"));
        }
    }

    /** The slug of a game is the ID in its manifests. */
    public boolean isValidSlug(String slug) {
        return slug != null && slugSchema.validate(StringNode.valueOf(slug)).isEmpty();
    }

    /** Returns everything that is wrong, so that the developer can correct it in one go. */
    public List<InvalidField> findInvalidFields(JsonNode manifest, String slug) {
        var invalidFields = new ArrayList<InvalidField>();
        for (var error : validateAgainstSchema(limitNumbers(manifest))) {
            invalidFields.add(new InvalidField(describeLocation(error), error.getMessage()));
        }
        checkRules(new CheckedManifest(manifest, invalidFields), slug);
        return invalidFields;
    }

    /** @param manifest without any invalid fields */
    public Manifest parseManifest(JsonNode manifest) {
        var resources = manifest.path("resources");
        return new Manifest(
                manifest.path("contractVersion").asString(),
                manifest.path("name").asString(),
                manifest.path("version").asString(),
                manifest.path("image").asString(),
                manifest.path("minPlayers").asInt(),
                manifest.path("maxPlayers").asInt(),
                manifest.path("port").asInt(),
                manifest.path("healthEndpoint").asString(),
                parseAmount(resources.path("cpu")),
                parseAmount(resources.path("memory")),
                manifest.path("maxSessionDurationMinutes").asInt(),
                manifest.path("lateJoin").asBoolean(false),
                parseAchievements(manifest.path("achievements")));
    }

    /** Games do not need any. */
    private static List<ManifestAchievement> parseAchievements(JsonNode achievements) {
        return achievements
                .valueStream()
                .map(achievement -> new ManifestAchievement(
                        achievement.path("id").asString(),
                        achievement.path("name").asString(),
                        achievement.path("description").asString()))
                .toList();
    }

    /**
     * The schema library fails with numbers beyond the range of a long. The largest possible number breaks the same
     * rules, except for those of the players, which have no upper limit in the schema.
     */
    private static JsonNode limitNumbers(JsonNode manifest) {
        if (!(manifest instanceof ObjectNode)) return manifest;
        var limitedManifest = (ObjectNode) manifest.deepCopy();
        manifest.properties().forEach(field -> {
            var number = field.getValue();
            if (number.isNumber() && !number.canConvertToInt()) {
                limitedManifest.put(field.getKey(), number.asDouble() > 0 ? Integer.MAX_VALUE : Integer.MIN_VALUE);
            }
        });
        return limitedManifest;
    }

    private List<Error> validateAgainstSchema(JsonNode manifest) {
        return manifestSchema.validate(
                manifest,
                executionContext ->
                        executionContext.executionConfig(configuration -> configuration.locale(Locale.ENGLISH)));
    }

    /** For example {@code resources.cpu}. */
    private static String describeLocation(Error error) {
        var location =
                error.getInstanceLocation().toString().replaceFirst("^/", "").replace('/', '.');
        // The error of a missing or unknown field belongs to the object around it.
        if (error.getProperty() == null) return location;
        return location.isEmpty() ? error.getProperty() : location + "." + error.getProperty();
    }

    /** Lets the rules look only at fields that the schema accepted. */
    private record CheckedManifest(JsonNode content, List<InvalidField> invalidFields) {

        boolean isUsable(String field) {
            return !content.at("/" + field.replace('.', '/')).isMissingNode()
                    && invalidFields.stream()
                            .noneMatch(invalidField -> invalidField.field().equals(field));
        }

        JsonNode getField(String field) {
            return content.at("/" + field.replace('.', '/'));
        }

        void addInvalidField(String field, String message) {
            invalidFields.add(new InvalidField(field, message));
        }
    }

    /** What the schema cannot express or what depends on this platform. */
    private void checkRules(CheckedManifest manifest, String slug) {
        if (manifest.isUsable("id") && !manifest.getField("id").asString().equals(slug)) {
            manifest.addInvalidField("id", "must be " + slug + ", the slug of this game");
        }
        checkVisibleText(manifest, "name");
        checkPlayers(manifest);
        checkAchievements(manifest);
        checkImageRegistry(manifest);
        checkLimit(manifest, "resources.cpu", properties.maxCpuMillis(), "m");
        checkLimit(manifest, "resources.memory", properties.maxMemoryMib(), "Mi");
    }

    private static void checkVisibleText(CheckedManifest manifest, String field) {
        if (!manifest.isUsable(field)) return;
        var text = manifest.getField(field).asString();
        if (!VisibleText.isCompletelyVisible(text) || !VisibleText.hasLetterOrDigit(text)) {
            manifest.addInvalidField(field, "must have visible characters only and at least one letter or digit");
        }
    }

    private static void checkAchievements(CheckedManifest manifest) {
        if (!manifest.isUsable("achievements")) return;
        var achievements = manifest.getField("achievements");
        var ids = new HashSet<String>();
        for (var index = 0; index < achievements.size(); index++) {
            var field = "achievements." + index;
            checkVisibleText(manifest, field + ".name");
            checkVisibleText(manifest, field + ".description");
            if (manifest.isUsable(field + ".id")
                    && !ids.add(manifest.getField(field + ".id").asString())) {
                manifest.addInvalidField(field + ".id", "must not be the same as the one of another achievement");
            }
        }
    }

    private static void checkPlayers(CheckedManifest manifest) {
        for (var field : List.of("minPlayers", "maxPlayers")) {
            if (manifest.isUsable(field) && !manifest.getField(field).canConvertToInt()) {
                manifest.addInvalidField(field, "is too large");
            }
        }
        if (manifest.isUsable("minPlayers")
                && manifest.isUsable("maxPlayers")
                && manifest.getField("minPlayers").asInt()
                        > manifest.getField("maxPlayers").asInt()) {
            manifest.addInvalidField("minPlayers", "must not exceed maxPlayers");
        }
    }

    private void checkImageRegistry(CheckedManifest manifest) {
        if (!manifest.isUsable("image")) return;
        var registryName =
                ImageReference.parse(manifest.getField("image").asString()).registryName();
        if (properties.findImageRegistry(registryName).isEmpty()) {
            var allowedNames = properties.imageRegistries().stream()
                    .map(RegistryProperties.ImageRegistry::name)
                    .toList();
            manifest.addInvalidField("image", "must be in one of these registries: " + String.join(", ", allowedNames));
        }
    }

    private static void checkLimit(CheckedManifest manifest, String field, int limit, String unit) {
        if (manifest.isUsable(field) && parseAmount(manifest.getField(field)) > limit) {
            manifest.addInvalidField(field, "must not exceed " + limit + unit);
        }
    }

    /** The schema makes sure that the number has at most nine digits. */
    private static int parseAmount(JsonNode amountWithUnit) {
        return Integer.parseInt(amountWithUnit.asString().replaceAll("[^0-9]", ""));
    }
}
