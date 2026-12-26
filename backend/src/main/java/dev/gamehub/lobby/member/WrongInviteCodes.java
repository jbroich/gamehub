package dev.gamehub.lobby.member;

import dev.gamehub.lobby.state.LobbyProperties;
import dev.gamehub.platform.ProblemException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Remembers who entered wrong invite codes, so that nobody finds a lobby by trying them out. In memory is enough,
 * because there is only one hub (ADR 007). By the ID in Keycloak, because it stays the same if somebody deletes their
 * profile and logs in again. {@code synchronized}, because the requests of all players use the same map.
 */
@Component
class WrongInviteCodes {

    private final LobbyProperties properties;
    private final Clock clock;
    private final Map<String, List<Instant>> timesByKeycloakSubject = new HashMap<>();

    WrongInviteCodes(LobbyProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /** Refuses once the limit is reached, before anyone learns whether the next code is correct. */
    synchronized void requireAttemptLeft(String keycloakSubject) {
        forgetOldTimes();
        if (timesByKeycloakSubject.getOrDefault(keycloakSubject, List.of()).size()
                >= properties.maxWrongInviteCodes()) {
            throw new ProblemException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "TOO_MANY_ATTEMPTS",
                    "Too many wrong invite codes, wait a moment and try again");
        }
    }

    synchronized void recordWrongCode(String keycloakSubject) {
        timesByKeycloakSubject
                .computeIfAbsent(keycloakSubject, key -> new ArrayList<>())
                .add(clock.instant());
    }

    /** For all players, so that nobody stays in memory. */
    private void forgetOldTimes() {
        var startOfPeriod = clock.instant().minus(properties.wrongInviteCodePeriod());
        timesByKeycloakSubject.values().forEach(times -> times.removeIf(time -> !time.isAfter(startOfPeriod)));
        timesByKeycloakSubject.values().removeIf(List::isEmpty);
    }
}
