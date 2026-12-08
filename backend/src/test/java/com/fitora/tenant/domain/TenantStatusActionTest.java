package com.fitora.tenant.domain;

import static com.fitora.tenant.api.TenantStatus.ACTIVE;
import static com.fitora.tenant.api.TenantStatus.CANCELLED;
import static com.fitora.tenant.api.TenantStatus.SUSPENDED;
import static com.fitora.tenant.api.TenantStatus.TRIAL;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;

/** The transition table of docs/api/tenant.md. */
class TenantStatusActionTest {

    @ParameterizedTest(name = "{0} + {1} -> {2}")
    @CsvSource({
        "TRIAL,     ACTIVATE, ACTIVE",
        "TRIAL,     SUSPEND,  SUSPENDED",
        "TRIAL,     CANCEL,   CANCELLED",
        "ACTIVE,    ACTIVATE, ",
        "ACTIVE,    SUSPEND,  SUSPENDED",
        "ACTIVE,    CANCEL,   CANCELLED",
        "SUSPENDED, ACTIVATE, ACTIVE",
        "SUSPENDED, SUSPEND,  ",
        "SUSPENDED, CANCEL,   CANCELLED",
        "CANCELLED, ACTIVATE, ",
        "CANCELLED, SUSPEND,  ",
        "CANCELLED, CANCEL,   ",
    })
    void followsTheTransitionTable(TenantStatus from, TenantStatusAction action,
            TenantStatus expected) {
        assertThat(action.nextStatus(from).orElse(null)).isEqualTo(expected);
    }

    @Test
    void onlySuspendAndCancelNeedAReason() {
        assertThat(TenantStatusAction.ACTIVATE.requiresReason()).isFalse();
        assertThat(TenantStatusAction.SUSPEND.requiresReason()).isTrue();
        assertThat(TenantStatusAction.CANCEL.requiresReason()).isTrue();
    }

    @Test
    void operationalMeansTrialOrActive() {
        assertThat(TRIAL.isOperational()).isTrue();
        assertThat(ACTIVE.isOperational()).isTrue();
        assertThat(SUSPENDED.isOperational()).isFalse();
        assertThat(CANCELLED.isOperational()).isFalse();
    }

    @Test
    void subscriptionDatesFollowTheStatus() {
        LocalDate start = LocalDate.of(2026, 1, 31);
        Instant now = Instant.parse("2026-01-31T04:00:00Z");
        Tenant trial = Tenant.register(UUID.randomUUID(), "Gym", "gym", "+94771234567",
                "1 Main Street", "Asia/Colombo", PlanCode.BASIC, true,
                new TenantOwner("Owner", "Owner@Example.com", "+94771234568"), now, start);
        assertThat(trial.getStatus()).isEqualTo(TRIAL);
        assertThat(trial.getOwner().getEmail()).isEqualTo("owner@example.com");
        assertThat(trial.getSubscription().getTrialEndsOn()).isEqualTo(start.plusDays(14));
        assertThat(trial.getSubscription().getCurrentPeriodEndsOn()).isNull();

        LocalDate later = LocalDate.of(2026, 2, 10);
        trial.changeStatus(TenantStatusAction.SUSPEND, SUSPENDED, "Unpaid", now, later);
        assertThat(trial.getSubscription().getTrialEndsOn()).isNull();
        assertThat(trial.getStatusReason()).isEqualTo("Unpaid");

        trial.changeStatus(TenantStatusAction.ACTIVATE, ACTIVE, null, now, later);
        assertThat(trial.getSubscription().getCurrentPeriodEndsOn()).isEqualTo(later.plusMonths(1));
        assertThat(trial.getStatusReason()).as("kept after activation").isEqualTo("Unpaid");
        assertThat(trial.getSubscription().getStartedOn()).isEqualTo(start);

        Tenant active = Tenant.register(UUID.randomUUID(), "Gym", "gym2", "+94771234567",
                "1 Main Street", "Asia/Colombo", PlanCode.BASIC, false,
                new TenantOwner("Owner", "o2@example.com", "+94771234568"), now, start);
        assertThat(active.getStatus()).isEqualTo(ACTIVE);
        assertThat(active.getSubscription().getTrialEndsOn()).isNull();
        assertThat(active.getSubscription().getCurrentPeriodEndsOn())
                .isEqualTo(LocalDate.of(2026, 2, 28));
    }
}
