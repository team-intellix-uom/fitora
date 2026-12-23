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
 * A prospect who may join the gym (docs/api/crm.md). Belongs to one branch. The service checks
 * the rules (allowed transitions, open-lead phone uniqueness); this class only keeps its fields
 * consistent with each other, as the table's check constraints require.
 */
@Entity
@Table(name = "lead")
public class Lead extends TenantScopedEntity {

    @Id
    private UUID id;

    @Column(name = "branch_id", nullable = false)
    private UUID branchId;

    @Column(name = "first_name", nullable = false, length = CrmFieldRules.NAME_MAX)
    private String firstName;

    @Column(name = "last_name", length = CrmFieldRules.NAME_MAX)
    private String lastName;

    @Column(nullable = false, length = 16)
    private String phone;

    @Column(length = CrmFieldRules.EMAIL_MAX)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LeadSource source;

    @Column(name = "source_detail", length = CrmFieldRules.SOURCE_DETAIL_MAX)
    private String sourceDetail;

    @Column(length = CrmFieldRules.INTEREST_MAX)
    private String interest;

    @Column(length = CrmFieldRules.NOTES_MAX)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LeadStatus status;

    @Column(name = "lost_reason", length = CrmFieldRules.LOST_REASON_MAX)
    private String lostReason;

    @Column(name = "status_changed_at", nullable = false)
    private Instant statusChangedAt;

    @Column(name = "last_contacted_at")
    private Instant lastContactedAt;

    @Column(name = "next_followup_at")
    private Instant nextFollowUpAt;

    @Column(name = "converted_member_id")
    private UUID convertedMemberId;

    @Column(name = "converted_member_number", length = 20)
    private String convertedMemberNumber;

    @Column(name = "converted_at")
    private Instant convertedAt;

    @Column(name = "created_by", updatable = false)
    private UUID createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** {@code null} until first saved, which is how Spring Data knows the entity is new. */
    @Version
    private Long version;

    protected Lead() {
    }

    /** A {@code NEW} lead of {@code tenantId}. */
    public Lead(UUID id, UUID tenantId, LeadDetails details, UUID createdBy, Instant now) {
        super(tenantId);
        this.id = Objects.requireNonNull(id, "id");
        this.status = LeadStatus.NEW;
        this.statusChangedAt = now;
        this.createdBy = createdBy;
        this.createdAt = now;
        update(details, now);
    }

    /** Replaces every editable detail. */
    public void update(LeadDetails details, Instant now) {
        this.branchId = details.branchId();
        this.firstName = details.firstName();
        this.lastName = details.lastName();
        this.phone = details.phone();
        this.email = details.email();
        this.source = details.source();
        this.sourceDetail = details.sourceDetail();
        this.interest = details.interest();
        this.notes = details.notes();
        this.updatedAt = now;
    }

    /** The current details, to apply a PATCH on top. */
    public LeadDetails details() {
        return new LeadDetails(branchId, firstName, lastName, phone, email, source, sourceDetail,
                interest, notes);
    }

    /**
     * Moves to {@code target}, which the caller has checked with {@link LeadStatus#canMoveTo}.
     * {@code lostReason} is kept for {@code LOST} and cleared otherwise.
     */
    public void moveTo(LeadStatus target, String lostReason, Instant now) {
        if (!status.canMoveTo(target)) {
            throw new IllegalStateException("Cannot move a lead from " + status + " to " + target);
        }
        this.status = target;
        this.lostReason = target == LeadStatus.LOST ? Objects.requireNonNull(lostReason) : null;
        this.statusChangedAt = now;
        this.updatedAt = now;
        if (target == LeadStatus.LOST) {
            this.nextFollowUpAt = null;
        }
    }

    /** Marks the lead converted into {@code memberId}; any open status (or LOST) may convert. */
    public void markConverted(UUID memberId, String memberNumber, Instant convertedAt,
            Instant now) {
        if (status == LeadStatus.CONVERTED) {
            throw new IllegalStateException("The lead is already converted");
        }
        this.status = LeadStatus.CONVERTED;
        this.lostReason = null;
        this.convertedMemberId = Objects.requireNonNull(memberId, "memberId");
        this.convertedMemberNumber = memberNumber;
        this.convertedAt = convertedAt;
        this.nextFollowUpAt = null;
        this.statusChangedAt = now;
        this.updatedAt = now;
    }

    /** The follow-up summary, recomputed by the service after each follow-up write. */
    public void followUpsChanged(Instant nextFollowUpAt, Instant lastContactedAt, Instant now) {
        this.nextFollowUpAt = nextFollowUpAt;
        this.lastContactedAt = lastContactedAt;
        this.updatedAt = now;
    }

    public String fullName() {
        return lastName == null ? firstName : firstName + " " + lastName;
    }

    public boolean isOverdue(Instant now) {
        return nextFollowUpAt != null && nextFollowUpAt.isBefore(now);
    }

    public UUID getId() {
        return id;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public LeadSource getSource() {
        return source;
    }

    public String getSourceDetail() {
        return sourceDetail;
    }

    public String getInterest() {
        return interest;
    }

    public String getNotes() {
        return notes;
    }

    public LeadStatus getStatus() {
        return status;
    }

    public String getLostReason() {
        return lostReason;
    }

    public Instant getStatusChangedAt() {
        return statusChangedAt;
    }

    public Instant getLastContactedAt() {
        return lastContactedAt;
    }

    public Instant getNextFollowUpAt() {
        return nextFollowUpAt;
    }

    public UUID getConvertedMemberId() {
        return convertedMemberId;
    }

    public String getConvertedMemberNumber() {
        return convertedMemberNumber;
    }

    public Instant getConvertedAt() {
        return convertedAt;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
