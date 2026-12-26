package com.fitora.attendance.domain;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Objects;
import java.util.UUID;

import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * One stay of a member at a branch: open from check-in until check-out. A visit still open after
 * midnight (business zone) counts as closed at 23:59:59 of its check-in day.
 *
 * <p>The member's number and name are copied at check-in, so lists and exports need no member
 * lookup; the member module stays the owner of the current values.
 */
@Entity
@Table(name = "attendance_visit")
public class Visit extends TenantScopedEntity {

    /** The local time an open visit is closed at, on its check-in day. */
    public static final LocalTime AUTO_CLOSE_TIME = LocalTime.of(23, 59, 59);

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
    @Column(nullable = false, updatable = false, length = 10)
    private CheckInMethod method;

    @Column(name = "checked_in_at", nullable = false, updatable = false)
    private Instant checkedInAt;

    @Column(name = "checked_out_at")
    private Instant checkedOutAt;

    @Column(name = "checked_in_by", updatable = false)
    private UUID checkedInBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    /** {@code null} until first saved, which is how Spring Data knows the entity is new. */
    @Version
    private Long version;

    protected Visit() {
    }

    /** An open visit of the current tenant. */
    public Visit(UUID id, UUID branchId, UUID memberId, String memberNumber, String memberName,
            CheckInMethod method, UUID checkedInBy, Instant now) {
        this.id = Objects.requireNonNull(id, "id");
        this.branchId = Objects.requireNonNull(branchId, "branchId");
        this.memberId = Objects.requireNonNull(memberId, "memberId");
        this.memberNumber = Objects.requireNonNull(memberNumber, "memberNumber");
        this.memberName = Objects.requireNonNull(memberName, "memberName");
        this.method = Objects.requireNonNull(method, "method");
        this.checkedInBy = checkedInBy;
        this.checkedInAt = Objects.requireNonNull(now, "now");
        this.createdAt = now;
    }

    public boolean isOpen() {
        return checkedOutAt == null;
    }

    /**
     * Closes the visit at {@code at}.
     *
     * @throws IllegalStateException when it is already closed (the service answers 409 first)
     */
    public void checkOut(Instant at) {
        if (!isOpen()) {
            throw new IllegalStateException("Visit " + id + " is already checked out");
        }
        this.checkedOutAt = at.isBefore(checkedInAt) ? checkedInAt : at;
    }

    /** 23:59:59 of the check-in day in {@code zone}: when a visit left open is closed. */
    public static Instant autoCloseTime(Instant checkedInAt, ZoneId zone) {
        return checkedInAt.atZone(zone).toLocalDate().atTime(AUTO_CLOSE_TIME).atZone(zone)
                .toInstant();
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

    public String getMemberNumber() {
        return memberNumber;
    }

    public String getMemberName() {
        return memberName;
    }

    public CheckInMethod getMethod() {
        return method;
    }

    public Instant getCheckedInAt() {
        return checkedInAt;
    }

    public Instant getCheckedOutAt() {
        return checkedOutAt;
    }
}
