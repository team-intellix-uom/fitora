package com.fitora.tenant.domain;

import java.time.Instant;
import java.util.UUID;

import com.fitora.common.domain.TenantScopedEntity;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * One row of a gym's status history (SRS FR-TEN-05): its registration or a status change.
 * Append-only. The tenant comes from {@code TenantContext}, so the Super Admin, who has no tenant,
 * saves it inside {@code TenantContext.enter(tenantId)}.
 */
@Entity
@Table(name = "tenant_status_history")
public class TenantStatusHistory extends TenantScopedEntity {

    /** {@code REGISTER}, one of {@link TenantStatusAction}, or {@code CHANGE_PLAN}. */
    public enum Action {
        REGISTER, ACTIVATE, SUSPEND, CANCEL, CHANGE_PLAN;

        static Action of(TenantStatusAction action) {
            return valueOf(action.name());
        }
    }

    /** Generated on insert, so Spring Data sees a new row and inserts it without a lookup. */
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, updatable = false)
    private Action action;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 20, updatable = false)
    private TenantStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 20, updatable = false)
    private TenantStatus toStatus;

    /** Set only for {@code CHANGE_PLAN}. */
    @Enumerated(EnumType.STRING)
    @Column(name = "from_plan", length = 20, updatable = false)
    private PlanCode fromPlan;

    /** Set only for {@code CHANGE_PLAN}. */
    @Enumerated(EnumType.STRING)
    @Column(name = "to_plan", length = 20, updatable = false)
    private PlanCode toPlan;

    @Column(length = FieldRules.REASON_MAX, updatable = false)
    private String reason;

    @Column(name = "changed_by", updatable = false)
    private UUID changedBy;

    @Column(name = "changed_at", nullable = false, updatable = false)
    private Instant changedAt;

    protected TenantStatusHistory() {
    }

    private TenantStatusHistory(Action action, TenantStatus fromStatus, TenantStatus toStatus,
            PlanCode fromPlan, PlanCode toPlan, String reason, UUID changedBy,
            Instant changedAt) {
        this.action = action;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.fromPlan = fromPlan;
        this.toPlan = toPlan;
        this.reason = reason;
        this.changedBy = changedBy;
        this.changedAt = changedAt;
    }

    /** The first row of a gym: registered in {@code status}. */
    public static TenantStatusHistory registered(TenantStatus status, UUID changedBy,
            Instant at) {
        return new TenantStatusHistory(Action.REGISTER, null, status, null, null, null,
                changedBy, at);
    }

    /** A status change from {@code from} to {@code to}. */
    public static TenantStatusHistory changed(TenantStatusAction action, TenantStatus from,
            TenantStatus to, String reason, UUID changedBy, Instant at) {
        return new TenantStatusHistory(Action.of(action), from, to, null, null, reason,
                changedBy, at);
    }

    /** A plan change (SRS FR-TEN-08); the gym keeps its {@code status}. */
    public static TenantStatusHistory planChanged(TenantStatus status, PlanCode from,
            PlanCode to, String reason, UUID changedBy, Instant at) {
        return new TenantStatusHistory(Action.CHANGE_PLAN, status, status, from, to, reason,
                changedBy, at);
    }

    public UUID getId() {
        return id;
    }

    public Action getAction() {
        return action;
    }

    public TenantStatus getFromStatus() {
        return fromStatus;
    }

    public TenantStatus getToStatus() {
        return toStatus;
    }

    public PlanCode getFromPlan() {
        return fromPlan;
    }

    public PlanCode getToPlan() {
        return toPlan;
    }

    public String getReason() {
        return reason;
    }

    public UUID getChangedBy() {
        return changedBy;
    }

    public Instant getChangedAt() {
        return changedAt;
    }
}
