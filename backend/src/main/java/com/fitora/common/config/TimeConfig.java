package com.fitora.common.config;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Time handling for every module.
 *
 * <ul>
 *   <li>Inject {@link Clock} instead of calling {@code LocalDate.now()} or {@code Instant.now()}
 *       directly, so tests can fix the time.
 *   <li>The clock is UTC: timestamps are stored as TIMESTAMPTZ in UTC.
 *   <li>Business dates ({@code LocalDate}) use the gym's time zone, by default
 *       {@code fitora.default-timezone} (Asia/Colombo): {@code LocalDate.now(clock.withZone(zone))}.
 * </ul>
 */
@Configuration
public class TimeConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    ZoneId defaultBusinessZone(@Value("${fitora.default-timezone}") String zone) {
        return ZoneId.of(zone);
    }
}
