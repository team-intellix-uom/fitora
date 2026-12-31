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

import com.fitora.tenant.api.CurrencyCode;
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
                "1 Main Street", "Asia/Colombo", PlanCode.BASIC, null, true,
                new TenantOwner("Owner", "Owner@Example.com", "+94771234568"), now, start);
        assertThat(trial.getStatus()).isEqualTo(TRIAL);
        assertThat(trial.getOwner().getEmail()).isEqualTo("owner@example.com");
        assertThat(trial.getSubscription().getTrialEndsOn()).isEqualTo(start.plusDays(14));
        assertThat(trial.getSubscription().getCurrentPeriodEndsOn()).isNull();

        LocalDate later = LocalDate.of(2026, 2, 10);
        trial.changeStatus(TenantStatusAction.SUSPEND, SUSPENDED, "Unpaid", now, later);
        assertThat(trial.getSubscription().getTrialEndsOn()).isNull();
        assertThat(trial.getStatusReason()).isEqualTo("Unpaid");

        trial.changeStatus(TenantStatusAction.ACTIVATE, ACTIVE, "Paid", now, later);
        assertThat(trial.getSubscription().getCurrentPeriodEndsOn()).isEqualTo(later.plusMonths(1));
        assertThat(trial.getStatusReason()).as("the latest reason").isEqualTo("Paid");
        assertThat(trial.getSubscription().getStartedOn()).isEqualTo(start);

        Tenant active = Tenant.register(UUID.randomUUID(), "Gym", "gym2", "+94771234567",
                "1 Main Street", "Asia/Colombo", PlanCode.BASIC, CurrencyCode.USD, false,
                new TenantOwner("Owner", "o2@example.com", "+94771234568"), now, start);
        assertThat(active.getStatus()).isEqualTo(ACTIVE);
        assertThat(active.getSubscription().getTrialEndsOn()).isNull();
        assertThat(active.getSubscription().getCurrentPeriodEndsOn())
                .isEqualTo(LocalDate.of(2026, 2, 28));
        assertThat(trial.getCurrency()).as("default").isEqualTo(CurrencyCode.LKR);
        assertThat(active.getCurrency()).isEqualTo(CurrencyCode.USD);
    }

    @Test
    void changingThePlanKeepsStatusReasonAndDates() {
        LocalDate start = LocalDate.of(2026, 1, 31);
        Instant registeredAt = Instant.parse("2026-01-31T04:00:00Z");
        Tenant gym = Tenant.register(UUID.randomUUID(), "Gym", "gym", "+94771234567",
                "1 Main Street", "Asia/Colombo", PlanCode.BASIC, null, true,
                new TenantOwner("Owner", "o@example.com", "+94771234568"), registeredAt, start);
        gym.changeStatus(TenantStatusAction.SUSPEND, SUSPENDED, "Unpaid", registeredAt, start);

        Instant later = Instant.parse("2026-02-10T04:00:00Z");
        gym.changePlan(PlanCode.PREMIUM, later);

        assertThat(gym.getPlan()).isEqualTo(PlanCode.PREMIUM);
        assertThat(gym.getUpdatedAt()).isEqualTo(later);
        assertThat(gym.getStatus()).isEqualTo(SUSPENDED);
        assertThat(gym.getStatusReason()).isEqualTo("Unpaid");
        assertThat(gym.getStatusChangedAt()).isEqualTo(registeredAt);
        assertThat(gym.getSubscription().getStartedOn()).isEqualTo(start);
    }

    @Test
    void aPlanChangeRowKeepsTheStatus() {
        Instant at = Instant.parse("2026-02-10T04:00:00Z");
        TenantStatusHistory row = TenantStatusHistory.planChanged(ACTIVE, PlanCode.BASIC,
                PlanCode.PREMIUM, "More branches", null, at);
        assertThat(row.getAction()).isEqualTo(TenantStatusHistory.Action.CHANGE_PLAN);
        assertThat(row.getFromStatus()).isEqualTo(ACTIVE);
        assertThat(row.getToStatus()).isEqualTo(ACTIVE);
        assertThat(row.getFromPlan()).isEqualTo(PlanCode.BASIC);
        assertThat(row.getToPlan()).isEqualTo(PlanCode.PREMIUM);
        assertThat(row.getReason()).isEqualTo("More branches");

        TenantStatusHistory status = TenantStatusHistory.changed(TenantStatusAction.CANCEL,
                ACTIVE, CANCELLED, "Closed", null, at);
        assertThat(status.getFromPlan()).isNull();
        assertThat(status.getToPlan()).isNull();
    }
}
