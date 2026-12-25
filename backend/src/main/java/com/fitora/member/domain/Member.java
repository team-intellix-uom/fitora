package com.fitora.member.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import org.hibernate.annotations.BatchSize;

import com.fitora.common.domain.TenantScopedEntity;

/**
 * A gym member of one tenant (docs/api/members.md). Members are never deleted, only archived, so
 * a member number is never reused. Erasing an archived member clears the personal data and keeps
 * the row; phone, date of birth, address and ID are null only then.
 */
@Entity
@Table(name = "member")
public class Member extends TenantScopedEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "member_seq", nullable = false, updatable = false)
    private int memberSeq;

    @Column(name = "member_number", nullable = false, updatable = false, length = 10)
    private String memberNumber;

    @Column(name = "first_name", nullable = false, length = 60)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 60)
    private String lastName;

    @Column(name = "preferred_name", length = 60)
    private String preferredName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Gender gender;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    @Column(length = 16)
    private String phone;

    @Column(length = 254)
    private String email;

    @Embedded
    private Address address;

    @Enumerated(EnumType.STRING)
    @Column(name = "id_type", length = 20)
    private IdType idType;

    @Column(name = "id_number", length = 20)
    private String idNumber;

    @Column(name = "home_branch_id", nullable = false)
    private UUID homeBranchId;

    @Column(name = "assigned_trainer_id")
    private UUID assignedTrainerId;

    /** Storage key of the profile photo; the API returns a pre-signed URL instead. */
    @Column(name = "photo_key")
    private String photoKey;

    @Column(name = "qr_token", nullable = false, length = 64)
    private String qrToken;

    @Enumerated(EnumType.STRING)
    @Column(name = "portal_access", nullable = false, length = 16)
    private PortalAccess portalAccess = PortalAccess.NONE;

    /** The portal user, or null without a portal account. TODO(M2-auth): set it with the account. */
    @Column(name = "portal_user_id")
    private UUID portalUserId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MemberStatus status = MemberStatus.ACTIVE;

    @Column(name = "joined_on", nullable = false)
    private LocalDate joinedOn;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @Column(name = "archive_reason", length = 500)
    private String archiveReason;

    @Column(name = "erased_at")
    private Instant erasedAt;

    /** The user who erased the personal data. */
    @Column(name = "erased_by")
    private UUID erasedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private long version;

    @OneToMany(mappedBy = "member", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    @BatchSize(size = 100)
    private List<EmergencyContact> emergencyContacts = new ArrayList<>();

    @OneToMany(mappedBy = "member", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("active DESC, createdAt ASC")
    @BatchSize(size = 100)
    private List<HealthWarning> healthWarnings = new ArrayList<>();

    protected Member() {
    }

    /** A newly registered, ACTIVE member. Personal details are set with the setters. */
    public Member(UUID tenantId, int memberSeq, String memberNumber, String qrToken, Instant now) {
        super(tenantId);
        this.memberSeq = memberSeq;
        this.memberNumber = memberNumber;
        this.qrToken = qrToken;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void addEmergencyContact(String name, String relationship, String phone,
            String alternatePhone) {
        emergencyContacts.add(new EmergencyContact(
                this, emergencyContacts.size(), name, relationship, phone, alternatePhone));
    }

    public void addHealthWarning(String condition, Severity severity, String notes, boolean active,
            Instant now) {
        healthWarnings.add(new HealthWarning(this, condition, severity, notes, active, now));
    }

    /**
     * Replaces the emergency contacts with {@code contacts}, in that order. A row whose id is in the
     * list is kept and updated; an unknown or repeated id, or none, adds a row; the rest are removed.
     */
    public void replaceEmergencyContacts(List<EmergencyContact.Data> contacts) {
        Map<UUID, EmergencyContact> current = new HashMap<>();
        emergencyContacts.forEach(c -> current.put(c.getId(), c));
        List<EmergencyContact> next = new ArrayList<>();
        for (EmergencyContact.Data data : contacts) {
            EmergencyContact kept = data.id() == null ? null : current.remove(data.id());
            if (kept != null) {
                kept.update(next.size(), data);
                next.add(kept);
            } else {
                next.add(new EmergencyContact(this, next.size(), data.name(), data.relationship(),
                        data.phone(), data.alternatePhone()));
            }
        }
        emergencyContacts.clear();
        emergencyContacts.addAll(next);
    }

    /**
     * Replaces the health warnings with {@code warnings}. A row whose id is in the list is kept
     * (with its {@code createdAt}) and updated; an unknown or repeated id, or none, adds a row; the
     * rest are removed. History is kept by sending a warning with {@code active = false}.
     */
    public void replaceHealthWarnings(List<HealthWarning.Data> warnings, Instant now) {
        Map<UUID, HealthWarning> current = new HashMap<>();
        healthWarnings.forEach(w -> current.put(w.getId(), w));
        List<HealthWarning> next = new ArrayList<>();
        for (HealthWarning.Data data : warnings) {
            HealthWarning kept = data.id() == null ? null : current.remove(data.id());
            if (kept != null) {
                kept.update(data, now);
                next.add(kept);
            } else {
                next.add(new HealthWarning(this, data.condition(), data.severity(), data.notes(),
                        data.active(), now));
            }
        }
        healthWarnings.clear();
        healthWarnings.addAll(next);
    }

    public boolean isArchived() {
        return status == MemberStatus.ARCHIVED;
    }

    public boolean isErased() {
        return status == MemberStatus.ERASED;
    }

    /**
     * Only ACTIVE or INACTIVE; archiving goes through {@link #archive}, erasing through
     * {@link #erase}.
     */
    public void changeStatus(MemberStatus newStatus) {
        if (newStatus == MemberStatus.ARCHIVED || newStatus == MemberStatus.ERASED) {
            throw new IllegalArgumentException("Use archive() or erase()");
        }
        this.status = newStatus;
    }

    public void archive(String reason, Instant now) {
        this.status = MemberStatus.ARCHIVED;
        this.archivedAt = now;
        this.archiveReason = reason;
        this.updatedAt = now;
    }

    public void restore(Instant now) {
        this.status = MemberStatus.ACTIVE;
        this.archivedAt = null;
        this.archiveReason = null;
        this.updatedAt = now;
    }

    /**
     * Clears the personal data for good. The caller checks that the member is archived and deletes
     * what isn't stored here: the notes and the photo file.
     */
    public void erase(UUID erasedBy, String newQrToken, Instant now) {
        this.status = MemberStatus.ERASED;
        this.erasedAt = now;
        this.erasedBy = erasedBy;
        this.firstName = "Erased";
        this.lastName = "member";
        this.preferredName = null;
        this.dateOfBirth = null;
        this.phone = null;
        this.email = null;
        this.address = null;
        this.idType = null;
        this.idNumber = null;
        this.photoKey = null;
        this.archiveReason = null;
        this.assignedTrainerId = null;
        this.portalAccess = PortalAccess.NONE;
        this.portalUserId = null;
        this.emergencyContacts.clear();
        this.healthWarnings.clear();
        regenerateQrToken(newQrToken, now);
    }

    /** The old token stops working at once (a printed card is invalidated). */
    public void regenerateQrToken(String newToken, Instant now) {
        this.qrToken = newToken;
        this.updatedAt = now;
    }

    /** {@code null} unassigns. Eligibility is the service's job. */
    public void assignTrainer(UUID trainerId, Instant now) {
        this.assignedTrainerId = trainerId;
        this.updatedAt = now;
    }

    public void touch(Instant now) {
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public int getMemberSeq() {
        return memberSeq;
    }

    public String getMemberNumber() {
        return memberNumber;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public String getPreferredName() {
        return preferredName;
    }

    public void setPreferredName(String preferredName) {
        this.preferredName = preferredName;
    }

    public Gender getGender() {
        return gender;
    }

    public void setGender(Gender gender) {
        this.gender = gender;
    }

    public LocalDate getDateOfBirth() {
        return dateOfBirth;
    }

    public void setDateOfBirth(LocalDate dateOfBirth) {
        this.dateOfBirth = dateOfBirth;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public Address getAddress() {
        return address;
    }

    public void setAddress(Address address) {
        this.address = address;
    }

    public IdType getIdType() {
        return idType;
    }

    public String getIdNumber() {
        return idNumber;
    }

    public void setIdentity(IdType idType, String idNumber) {
        this.idType = idType;
        this.idNumber = idNumber;
    }

    public UUID getHomeBranchId() {
        return homeBranchId;
    }

    public void setHomeBranchId(UUID homeBranchId) {
        this.homeBranchId = homeBranchId;
    }

    public UUID getAssignedTrainerId() {
        return assignedTrainerId;
    }

    public String getPhotoKey() {
        return photoKey;
    }

    public String getQrToken() {
        return qrToken;
    }

    public PortalAccess getPortalAccess() {
        return portalAccess;
    }

    public UUID getPortalUserId() {
        return portalUserId;
    }

    public MemberStatus getStatus() {
        return status;
    }

    public LocalDate getJoinedOn() {
        return joinedOn;
    }

    public void setJoinedOn(LocalDate joinedOn) {
        this.joinedOn = joinedOn;
    }

    public Instant getArchivedAt() {
        return archivedAt;
    }

    public String getArchiveReason() {
        return archiveReason;
    }

    public Instant getErasedAt() {
        return erasedAt;
    }

    public UUID getErasedBy() {
        return erasedBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public List<EmergencyContact> getEmergencyContacts() {
        return Collections.unmodifiableList(emergencyContacts);
    }

    public List<HealthWarning> getHealthWarnings() {
        return Collections.unmodifiableList(healthWarnings);
    }
}
