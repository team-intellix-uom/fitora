package com.fitora.common.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class TimeConfigTest {

    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withUserConfiguration(TimeConfig.class)
            .withPropertyValues("fitora.default-timezone=Asia/Colombo");

    @Test
    void providesUtcClockAndColomboBusinessZone() {
        context.run(ctx -> {
            assertThat(ctx.getBean(Clock.class).getZone()).isEqualTo(ZoneOffset.UTC);
            assertThat(ctx.getBean(ZoneId.class)).isEqualTo(ZoneId.of("Asia/Colombo"));
        });
    }

    @Test
    void rejectsAnUnknownZone() {
        context.withPropertyValues("fitora.default-timezone=Mars/Olympus")
                .run(ctx -> assertThat(ctx).hasFailed());
    }
}
