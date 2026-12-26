package dev.gamehub.platform;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.HubTest;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.TreeMap;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import tools.jackson.core.PrettyPrinter;
import tools.jackson.core.util.DefaultIndenter;
import tools.jackson.core.util.DefaultPrettyPrinter;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** The types of the frontend are generated from openapi.json, so it must match the code. */
@AutoConfigureMockMvc(addFilters = false)
class OpenApiTest extends HubTest {

    private static final Path FILE = Path.of("openapi.json");

    /** The same line breaks on Windows. */
    private static final PrettyPrinter LINES =
            new DefaultPrettyPrinter().withObjectIndenter(new DefaultIndenter("  ", "\n"));

    static {
        // Comes from the session, not from the caller.
        SpringDocUtils.getConfig().addRequestWrapperToIgnore(CsrfToken.class);
    }

    @TestConfiguration
    static class Description {

        @Bean
        OpenAPI api() {
            return new OpenAPI()
                    .info(new Info().title("GameHub API").version("v1"))
                    .servers(List.of());
        }

        /** The hub always sends and expects every field. */
        @Bean
        OpenApiCustomizer everyFieldIsRequired() {
            return api -> api.getComponents().getSchemas().values().stream()
                    .filter(schema -> schema.getProperties() != null)
                    .forEach(schema -> schema.setRequired(List.copyOf(
                            new TreeSet<String>(schema.getProperties().keySet()))));
        }
    }

    @Autowired
    private MockMvcTester mvc;

    @Test
    void theStoredDescriptionMatchesTheCode() throws IOException {
        var json = JsonMapper.builder()
                .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
                .build();
        var answer = mvc.get().uri("/v3/api-docs").exchange().getResponse().getContentAsString();
        var current = json.writer().with(LINES).writeValueAsString(json.readValue(answer, TreeMap.class)) + "\n";

        if (Boolean.getBoolean("openapi.update")) Files.writeString(FILE, current);

        assertThat(Files.exists(FILE) ? Files.readString(FILE) : "")
                .as("Update with: ./mvnw test -Dtest=OpenApiTest -Dopenapi.update=true")
                .isEqualTo(current);
    }
}
