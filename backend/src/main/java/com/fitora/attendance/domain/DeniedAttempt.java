package com.fitora.attendance.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A check-in that was refused. Not an error: it is recorded, counted in the daily summary's
 * {@code deniedAttempts}, and never changes.
 */
@Entity
@Table(name = "attendance_denied_attempt")
public class DeniedAttempt extends TenantScopedEntity {

    @Id
    private UUID id;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "member_id", nullable = false, updatable = false)
    private UUID memberId;

    @Column(name = "member_number", nullable = false, updatable = false, length = 20)
    private String memberNumber;

    @Column(name = "member_name", nullable = false, updatable = false, length = 130)
    private String memberName;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, updatable = false, length = 30)
    private AccessReasonCode reasonCode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 10)
    private CheckInMethod method;

    @Column(name = "attempted_at", nullable = false, updatable = false)
    private Instant attemptedAt;

    @Column(name = "attempted_by", updatable = false)
    private UUID attemptedBy;

    protected DeniedAttempt() {
    }

    /** A refused check-in of the current tenant; {@code reasonCode} must not be {@code OK}. */
    public DeniedAttempt(UUID id, UUID branchId, UUID memberId, String memberNumber,
            String memberName, AccessReasonCode reasonCode, CheckInMethod method,
            UUID attemptedBy, Instant now) {
        if (reasonCode.allowed()) {
            throw new IllegalArgumentException("An allowed check-in is not a denied attempt");
        }
        this.id = Objects.requireNonNull(id, "id");
        this.branchId = Objects.requireNonNull(branchId, "branchId");
        this.memberId = Objects.requireNonNull(memberId, "memberId");
        this.memberNumber = Objects.requireNonNull(memberNumber, "memberNumber");
        this.memberName = Objects.requireNonNull(memberName, "memberName");
        this.reasonCode = reasonCode;
        this.method = Objects.requireNonNull(method, "method");
        this.attemptedBy = attemptedBy;
        this.attemptedAt = Objects.requireNonNull(now, "now");
    }

    public UUID getId() {
        return id;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getMemberId() {
        return memberId;
    }

    public AccessReasonCode getReasonCode() {
        return reasonCode;
    }

    public CheckInMethod getMethod() {
        return method;
    }

    public Instant getAttemptedAt() {
        return attemptedAt;
    }
}
