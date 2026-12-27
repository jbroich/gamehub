package dev.gamehub.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.lifecycle.Startables;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** The whole hub with a real PostgreSQL and a real Keycloak. All test classes share them. */
@SpringBootTest(
        webEnvironment = WebEnvironment.RANDOM_PORT,
        properties = {
            // Several hubs with clocks of their own share the database. None may close the lobbies of another one.
            "gamehub.lobby.inactivity-check-interval=1d",
            // Several hubs run at the same time, so each takes any free port.
            "gamehub.game-api.port=0",
            "gamehub.session.instance-token-key=test-instance-token-key-only-for-tests",
            "gamehub.session.instance-address=http://gs-{id}.play.localhost:8088",
            "gamehub.reconciler.game-api-url=http://hub.test:8081/game-api/v1"
        })
@Import(HubTest.TestClock.class)
public abstract class HubTest {

    /** The same version as in compose.yaml. */
    protected static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.7-alpine");

    protected static final KeycloakContainer KEYCLOAK = new KeycloakContainer();

    static {
        Startables.deepStart(POSTGRES, KEYCLOAK).join();
    }

    @DynamicPropertySource
    static void registerConnections(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("gamehub.public-url", () -> Browser.HUB);
        registry.add("gamehub.keycloak.realm-url", KEYCLOAK::getRealmUrl);
        registry.add("gamehub.keycloak.client-id", () -> "gamehub");
        registry.add("gamehub.keycloak.client-secret", () -> "gamehub-local");
        registry.add("gamehub.invitation.keycloak-admin-url", KEYCLOAK::getAdminUrl);
        registry.add("gamehub.invitation.client-id", () -> "gamehub-accounts");
        registry.add("gamehub.invitation.client-secret", () -> "gamehub-accounts-local");
    }

    @LocalServerPort
    protected int port;

    @Autowired
    protected MutableClock clock;

    @Autowired
    protected JdbcClient jdbc;

    protected Browser openBrowser() {
        return new Browser(port);
    }

    /** Creates an account the way an admin does in Keycloak, and logs in with it. */
    protected Browser openBrowserWithNewAccount(String username) {
        KEYCLOAK.createUser(username, "correct horse");
        return openBrowser().login(username, "correct horse");
    }

    @TestConfiguration
    static class TestClock {

        @Bean
        @Primary
        MutableClock mutableClock() {
            return new MutableClock();
        }
    }

    /** Follows the real time, because Keycloak does as well, but can run ahead. Never goes back, also between tests. */
    public static class MutableClock extends Clock {

        private Duration offset = Duration.ZERO;

        public void advance(Duration duration) {
            offset = offset.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Instant instant() {
            return Instant.now().plus(offset);
        }
    }
}
