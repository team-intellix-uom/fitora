package com.fitora.auth.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.fitora.auth.api.Roles;
import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/** A user of one gym: staff or a member with a portal account. */
@Entity
@Table(name = "users")
public class User extends TenantScopedEntity implements Account {

    /** Assigned by the application, so the dev seed can use the frontend's fixed ids. */
    @Id
    private UUID id;

    /** Lower case, unique in the gym. */
    @Column(nullable = false, length = 254)
    private String email;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(length = 16)
    private String phone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Roles role;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "allowed_branch_ids", nullable = false)
    private List<UUID> allowedBranchIds;

    @Column(name = "member_id")
    private UUID memberId;

    @Embedded
    private LoginState login;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /** {@code null} until first saved, which is how Spring Data knows the entity is new. */
    @Version
    private Long version;

    protected User() {
    }

    /**
     * An enabled user.
     *
     * @param branchIds required for staff other than an OWNER, for whom it must be empty
     * @param memberId set exactly for a MEMBER
     */
    public User(UUID id, UUID tenantId, String email, String passwordHash, String fullName,
            String phone, Roles role, List<UUID> branchIds, UUID memberId, boolean emailVerified,
            Instant now) {
        super(tenantId);
        if (role == Roles.SUPER_ADMIN) {
            throw new IllegalArgumentException("A super admin is a PlatformUser");
        }
        if ((role == Roles.MEMBER) != (memberId != null)) {
            throw new IllegalArgumentException("memberId is for role MEMBER, and required there");
        }
        // "No branches" reads as "all branches" for an owner, so it must not happen to others.
        if (role == Roles.OWNER ? !branchIds.isEmpty()
                : role != Roles.MEMBER && branchIds.isEmpty()) {
            throw new IllegalArgumentException("Wrong branches for role " + role);
        }
        this.id = id;
        this.email = Emails.normalize(email);
        this.login = new LoginState(passwordHash, emailVerified);
        this.fullName = fullName;
        this.phone = phone;
        this.role = role;
        this.allowedBranchIds = List.copyOf(branchIds);
        this.memberId = memberId;
        this.createdAt = now;
        this.updatedAt = now;
    }

    @Override
    public UUID getId() {
        return id;
    }

    @Override
    public String getEmail() {
        return email;
    }

    @Override
    public String getFullName() {
        return fullName;
    }

    public String getPhone() {
        return phone;
    }

    @Override
    public Roles getRole() {
        return role;
    }

    @Override
    public List<UUID> getAllowedBranchIds() {
        return List.copyOf(allowedBranchIds);
    }

    @Override
    public UUID getMemberId() {
        return memberId;
    }

    @Override
    public LoginState getLogin() {
        return login;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
