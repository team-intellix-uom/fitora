package com.fitora.tenant.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * A gym on the platform. A platform table, so not tenant-scoped: {@code ArchitectureTest} exempts
 * it by its simple name, which must stay {@code Tenant}. Owner and subscription are embedded, so
 * no other platform entity is needed.
 */
@Entity
@Table(name = "tenant")
public class Tenant {

    /** Assigned by the application, so the dev seed can use the frontend's fixed ids. */
    @Id
    private UUID id;

    @Column(nullable = false, length = FieldRules.NAME_MAX)
    private String name;

    /** Lower case, unique on the platform. */
    @Column(nullable = false, length = FieldRules.SLUG_MAX)
    private String slug;

    @Column(name = "contact_phone", nullable = false, length = 16)
    private String contactPhone;

    @Column(nullable = false, length = FieldRules.ADDRESS_MAX)
    private String address;

    @Column(nullable = false, length = 64)
    private String timezone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PlanCode plan;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TenantStatus status;

    @Embedded
    private TenantOwner owner;

    @Embedded
    private TenantSubscription subscription;

    @Column(name = "status_changed_at", nullable = false)
    private Instant statusChangedAt;

    /** The last {@code SUSPEND} / {@code CANCEL} reason; kept after re-activation. */
    @Column(name = "status_reason", length = FieldRules.REASON_MAX)
    private String statusReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** {@code null} until first saved, which is how Spring Data knows the entity is new. */
    @Version
    private Long version;

    protected Tenant() {
    }

    /**
     * A newly registered gym: {@code TRIAL} for {@link FieldRules#TRIAL_DAYS} days, or
     * {@code ACTIVE} with a first one-month period.
     *
     * @param today business date in {@code timezone}
     */
    public static Tenant register(UUID id, String name, String slug, String contactPhone,
            String address, String timezone, PlanCode plan, boolean startTrial, TenantOwner owner,
            Instant now, LocalDate today) {
        Tenant tenant = new Tenant();
        tenant.id = id;
        tenant.name = name;
        tenant.slug = FieldRules.lowerTrimToNull(slug);
        tenant.contactPhone = contactPhone;
        tenant.address = address;
        tenant.timezone = timezone;
        tenant.plan = plan;
        tenant.status = startTrial ? TenantStatus.TRIAL : TenantStatus.ACTIVE;
        tenant.owner = owner;
        tenant.subscription = TenantSubscription.start(startTrial, today);
        tenant.statusChangedAt = now;
        tenant.createdAt = now;
        tenant.updatedAt = now;
        return tenant;
    }

    /**
     * Applies an allowed status change ({@link TenantStatusAction#nextStatus}).
     *
     * @param reason stored for {@code SUSPEND} and {@code CANCEL}, ignored for {@code ACTIVATE}
     * @param today business date in the gym's time zone
     */
    public void changeStatus(TenantStatusAction action, TenantStatus next, String reason,
            Instant now, LocalDate today) {
        subscription = subscription.after(action, next, today);
        status = next;
        statusChangedAt = now;
        if (action.requiresReason()) {
            statusReason = reason;
        }
        updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getSlug() {
        return slug;
    }

    public String getContactPhone() {
        return contactPhone;
    }

    public String getAddress() {
        return address;
    }

    public String getTimezone() {
        return timezone;
    }

    public PlanCode getPlan() {
        return plan;
    }

    public TenantStatus getStatus() {
        return status;
    }

    public TenantOwner getOwner() {
        return owner;
    }

    public TenantSubscription getSubscription() {
        return subscription;
    }

    public Instant getStatusChangedAt() {
        return statusChangedAt;
    }

    public String getStatusReason() {
        return statusReason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
