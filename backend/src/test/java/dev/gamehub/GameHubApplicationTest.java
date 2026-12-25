package dev.gamehub;

import static org.assertj.core.api.Assertions.assertThat;

import io.fabric8.kubernetes.api.model.Pod;
import io.fabric8.kubernetes.api.model.PodBuilder;
import io.fabric8.kubernetes.api.model.Quantity;
import io.fabric8.kubernetes.client.utils.Serialization;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
class GameHubApplicationTest {

    @Autowired
    private MockMvcTester mvc;

    @Autowired
    private JsonMapper springMapper;

    @Test
    void reportsReadiness() {
        assertThat(mvc.get().uri("/actuator/health/readiness"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.status")
                .isEqualTo("UP");
    }

    /** Fabric8 und Spring Boot teilen sich Jackson. Unpassende Versionen fallen hier auf. */
    @Test
    void fabric8AndSpringSerializeSideBySide() {
        var pod = new PodBuilder()
                .withNewMetadata()
                .withName("gs-test")
                .endMetadata()
                .withNewSpec()
                .addNewContainer()
                .withName("game")
                .withNewResources()
                .addToLimits("memory", new Quantity("256Mi"))
                .endResources()
                .endContainer()
                .endSpec()
                .build();

        var json = Serialization.asJson(pod);

        assertThat(Serialization.unmarshal(json, Pod.class)).isEqualTo(pod);
        assertThat(springMapper
                        .readTree(json)
                        .at("/spec/containers/0/resources/limits/memory")
                        .asString())
                .isEqualTo("256Mi");
    }
}
