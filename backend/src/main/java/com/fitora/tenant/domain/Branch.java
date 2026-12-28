package com.fitora.tenant.domain;

import java.time.Instant;
import java.util.UUID;

import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/** A location of a gym. Tenant-scoped; other modules reference it by id ({@code branchId}). */
@Entity
@Table(name = "branch")
public class Branch extends TenantScopedEntity {

    /** Assigned by the application, so the dev seed can use the frontend's fixed ids. */
    @Id
    private UUID id;

    @Column(nullable = false, length = FieldRules.NAME_MAX)
    private String name;

    /** Upper case, unique in the tenant. */
    @Column(nullable = false, length = 10)
    private String code;

    @Column(nullable = false, length = FieldRules.ADDRESS_MAX)
    private String address;

    @Column(nullable = false, length = 16)
    private String phone;

    @Column(length = FieldRules.EMAIL_MAX)
    private String email;

    @Column(nullable = false, length = 64)
    private String timezone;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** {@code null} until first saved, which is how Spring Data knows the entity is new. */
    @Version
    private Long version;

    protected Branch() {
    }

    /** A new, active branch of {@code tenantId}. */
    public Branch(UUID id, UUID tenantId, String name, String code, String address, String phone,
            String email, String timezone, Instant now) {
        super(tenantId);
        this.id = id;
        this.active = true;
        this.createdAt = now;
        set(name, code, address, phone, email, timezone, now);
    }

    /** Replaces every editable field. */
    public void update(String name, String code, String address, String phone, String email,
            String timezone, boolean active, Instant now) {
        this.active = active;
        set(name, code, address, phone, email, timezone, now);
    }

    private void set(String name, String code, String address, String phone, String email,
            String timezone, Instant now) {
        this.name = name;
        this.code = FieldRules.upperTrimToNull(code);
        this.address = address;
        this.phone = phone;
        this.email = FieldRules.lowerTrimToNull(email);
        this.timezone = timezone;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getCode() {
        return code;
    }

    public String getAddress() {
        return address;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public String getTimezone() {
        return timezone;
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
