package dev.gamehub.statistics.result;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

/** Days and months as the players see them, and not the server. */
@Component
@EnableConfigurationProperties(StatisticsProperties.class)
public class PlayerCalendar {

    private final StatisticsProperties properties;
    private final Clock clock;

    PlayerCalendar(StatisticsProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    public LocalDate getDay(Instant instant) {
        return LocalDate.ofInstant(instant, properties.timeZone());
    }

    public Instant getStartOfMonth() {
        return getDay(clock.instant())
                .withDayOfMonth(1)
                .atStartOfDay(properties.timeZone())
                .toInstant();
    }
}
