package com.fitora.tenant.domain;

import java.time.LocalDate;

import com.fitora.tenant.api.TenantStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * Subscription dates of a gym (business dates in the gym's time zone). The plan and status live
 * on {@link Tenant}; the API repeats them inside {@code subscription}.
 */
@Embeddable
public class TenantSubscription {

    @Column(name = "subscription_started_on", nullable = false)
    private LocalDate startedOn;

    /** Set while {@code TRIAL}. */
    @Column(name = "trial_ends_on")
    private LocalDate trialEndsOn;

    /** Set once the gym has been {@code ACTIVE}. */
    @Column(name = "current_period_ends_on")
    private LocalDate currentPeriodEndsOn;

    protected TenantSubscription() {
    }

    private TenantSubscription(LocalDate startedOn, LocalDate trialEndsOn,
            LocalDate currentPeriodEndsOn) {
        this.startedOn = startedOn;
        this.trialEndsOn = trialEndsOn;
        this.currentPeriodEndsOn = currentPeriodEndsOn;
    }

    /** A {@link FieldRules#TRIAL_DAYS}-day trial, or a first one-month period. */
    static TenantSubscription start(boolean trial, LocalDate today) {
        return trial
                ? new TenantSubscription(today, today.plusDays(FieldRules.TRIAL_DAYS), null)
                : new TenantSubscription(today, null, today.plusMonths(1));
    }

    /**
     * The dates after a status change: activating starts a new one-month period from today; the
     * trial end is kept only while the gym is still in {@code TRIAL}.
     */
    TenantSubscription after(TenantStatusAction action, TenantStatus next, LocalDate today) {
        return new TenantSubscription(
                startedOn,
                next == TenantStatus.TRIAL ? trialEndsOn : null,
                action == TenantStatusAction.ACTIVATE ? today.plusMonths(1) : currentPeriodEndsOn);
    }

    public LocalDate getStartedOn() {
        return startedOn;
    }

    public LocalDate getTrialEndsOn() {
        return trialEndsOn;
    }

    public LocalDate getCurrentPeriodEndsOn() {
        return currentPeriodEndsOn;
    }
}
