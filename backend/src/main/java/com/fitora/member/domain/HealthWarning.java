package com.fitora.member.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * A medical condition staff must know about. Inactive warnings are kept as history and are never
 * shown in the profile banner.
 */
@Entity
@Table(name = "member_health_warning")
public class HealthWarning {

    /** The editable fields of a warning; {@code id} names an existing row to keep, or is null. */
    public record Data(UUID id, String condition, Severity severity, String notes, boolean active) {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id", nullable = false, updatable = false)
    private Member member;

    @Column(nullable = false, length = 120)
    private String condition;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Severity severity;

    @Column(length = 1000)
    private String notes;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected HealthWarning() {
    }

    HealthWarning(Member member, String condition, Severity severity, String notes, boolean active,
            Instant now) {
        this.member = member;
        this.tenantId = member.getTenantId();
        this.condition = condition;
        this.severity = severity;
        this.notes = notes;
        this.active = active;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /**
     * Overwrites the editable fields. {@code updatedAt} moves only when something changed, and
     * {@code createdAt} is kept, so a deactivated warning stays in the history as it was.
     */
    void update(Data data, Instant now) {
        boolean changed = !Objects.equals(condition, data.condition())
                || severity != data.severity()
                || !Objects.equals(notes, data.notes())
                || active != data.active();
        if (changed) {
            this.condition = data.condition();
            this.severity = data.severity();
            this.notes = data.notes();
            this.active = data.active();
            this.updatedAt = now;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public Member getMember() {
        return member;
    }

    public String getCondition() {
        return condition;
    }

    public Severity getSeverity() {
        return severity;
    }

    public String getNotes() {
        return notes;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
