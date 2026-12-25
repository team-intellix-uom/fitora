package com.fitora.auth.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;

import org.junit.jupiter.api.Test;

class LoginStateTest {

    private static final Instant NOW = Instant.parse("2026-12-24T04:00:00Z");

    private final LoginState login = new LoginState("hash", true);

    private void fail(int times, Instant at) {
        for (int i = 0; i < times; i++) {
            login.recordFailure(at);
        }
    }

    @Test
    void theFifthFailureInARowLocksForFifteenMinutes() {
        fail(4, NOW);
        assertThat(login.isLocked(NOW)).isFalse();
        fail(1, NOW);
        assertThat(login.getLockedUntil()).isEqualTo(NOW.plusSeconds(900));
        fail(3, NOW.plusSeconds(60));
        assertThat(login.getLockedUntil()).as("not extended").isEqualTo(NOW.plusSeconds(900));
    }

    @Test
    void afterTheLockRunsOutCountingStartsAgain() {
        fail(5, NOW);
        Instant later = NOW.plusSeconds(900);
        assertThat(login.isLocked(later)).isFalse();
        fail(1, later);
        assertThat(login.isLocked(later)).isFalse();
        assertThat(login.getFailedLoginCount()).isEqualTo(1);
    }

    @Test
    void aSuccessResetsTheCount() {
        fail(4, NOW);
        login.recordSuccess(NOW);
        fail(4, NOW);
        assertThat(login.isLocked(NOW)).isFalse();
        assertThat(login.getLastLoginAt()).isEqualTo(NOW);
    }
}
