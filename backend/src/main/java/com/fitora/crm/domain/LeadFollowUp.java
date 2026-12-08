package com.fitora.crm.domain;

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
import jakarta.persistence.Version;

/**
 * A contact with a lead: scheduled (and later done or cancelled), or logged as done straight away
 * (docs/api/crm.md#follow-ups). References its lead by id; the lead's {@code nextFollowUpAt} and
 * {@code lastContactedAt} are kept by the service.
 */
@Entity
@Table(name = "lead_followup")
public class LeadFollowUp extends TenantScopedEntity {

    @Id
    private UUID id;

    @Column(name = "lead_id", nullable = false, updatable = false)
    private UUID leadId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FollowUpChannel channel;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FollowUpStatus status;

    @Column(name = "due_at")
    private Instant dueAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private FollowUpOutcome outcome;

    @Column(length = CrmFieldRules.NOTES_MAX)
    private String notes;

    @Column(name = "created_by", updatable = false)
    private UUID createdBy;

    @Column(name = "completed_by")
    private UUID completedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private Long version;

    protected LeadFollowUp() {
    }

    private LeadFollowUp(UUID tenantId, UUID leadId, FollowUpChannel channel, String notes,
            UUID createdBy, Instant now) {
        super(tenantId);
        this.id = UUID.randomUUID();
        this.leadId = Objects.requireNonNull(leadId, "leadId");
        this.channel = Objects.requireNonNull(channel, "channel");
        this.notes = notes;
        this.createdBy = createdBy;
        this.createdAt = now;
        this.updatedAt = now;
    }

    /** A {@code SCHEDULED} follow-up due at {@code dueAt}. */
    public static LeadFollowUp scheduled(UUID tenantId, UUID leadId, FollowUpChannel channel,
            Instant dueAt, String notes, UUID createdBy, Instant now) {
        LeadFollowUp f = new LeadFollowUp(tenantId, leadId, channel, notes, createdBy, now);
        f.status = FollowUpStatus.SCHEDULED;
        f.dueAt = Objects.requireNonNull(dueAt, "dueAt");
        return f;
    }

    /** A contact that already happened: {@code DONE}, without a due time. */
    public static LeadFollowUp logged(UUID tenantId, UUID leadId, FollowUpChannel channel,
            FollowUpOutcome outcome, Instant completedAt, String notes, UUID createdBy,
            Instant now) {
        LeadFollowUp f = new LeadFollowUp(tenantId, leadId, channel, notes, createdBy, now);
        f.status = FollowUpStatus.DONE;
        f.outcome = Objects.requireNonNull(outcome, "outcome");
        f.completedAt = Objects.requireNonNull(completedAt, "completedAt");
        f.completedBy = createdBy;
        return f;
    }

    public boolean isScheduled() {
        return status == FollowUpStatus.SCHEDULED;
    }

    /** Marks a scheduled follow-up done. {@code notes} replaces the notes when not null. */
    public void complete(FollowUpOutcome outcome, String notes, Instant completedAt,
            UUID completedBy, Instant now) {
        requireScheduled();
        this.status = FollowUpStatus.DONE;
        this.outcome = Objects.requireNonNull(outcome, "outcome");
        this.completedAt = Objects.requireNonNull(completedAt, "completedAt");
        this.completedBy = completedBy;
        if (notes != null) {
            this.notes = notes;
        }
        this.updatedAt = now;
    }

    /** Changes when, how or why a scheduled follow-up happens. */
    public void reschedule(FollowUpChannel channel, Instant dueAt, String notes, Instant now) {
        requireScheduled();
        this.channel = Objects.requireNonNull(channel, "channel");
        this.dueAt = Objects.requireNonNull(dueAt, "dueAt");
        this.notes = notes;
        this.updatedAt = now;
    }

    public void cancel(Instant now) {
        requireScheduled();
        this.status = FollowUpStatus.CANCELLED;
        this.updatedAt = now;
    }

    public boolean isOverdue(Instant now) {
        return isScheduled() && dueAt.isBefore(now);
    }

    private void requireScheduled() {
        if (!isScheduled()) {
            throw new IllegalStateException("The follow-up is " + status);
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getLeadId() {
        return leadId;
    }

    public FollowUpChannel getChannel() {
        return channel;
    }

    public FollowUpStatus getStatus() {
        return status;
    }

    public Instant getDueAt() {
        return dueAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public FollowUpOutcome getOutcome() {
        return outcome;
    }

    public String getNotes() {
        return notes;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public UUID getCompletedBy() {
        return completedBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
