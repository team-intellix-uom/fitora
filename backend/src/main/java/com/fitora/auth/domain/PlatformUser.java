package com.fitora.auth.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fitora.auth.api.Roles;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * A platform operator ({@code SUPER_ADMIN}). Not tenant-scoped: {@code ArchitectureTest} exempts it
 * by its simple name, which must stay {@code PlatformUser}.
 */
@Entity
@Table(name = "platform_users")
public class PlatformUser implements Account {

    @Id
    private UUID id;

    /** Lower case, unique on the platform. */
    @Column(nullable = false, length = 254)
    private String email;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(length = 16)
    private String phone;

    @Embedded
    private LoginState login;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private Long version;

    protected PlatformUser() {
    }

    public PlatformUser(UUID id, String email, String passwordHash, String fullName, String phone,
            boolean emailVerified, Instant now) {
        this.id = id;
        this.email = Emails.normalize(email);
        this.login = new LoginState(passwordHash, emailVerified);
        this.fullName = fullName;
        this.phone = phone;
        this.createdAt = now;
        this.updatedAt = now;
    }

    @Override
    public UUID getId() {
        return id;
    }

    @Override
    public UUID getTenantId() {
        return null;
    }

    @Override
    public String getEmail() {
        return email;
    }

    @Override
    public String getFullName() {
        return fullName;
    }

    @Override
    public Roles getRole() {
        return Roles.SUPER_ADMIN;
    }

    @Override
    public List<UUID> getAllowedBranchIds() {
        return List.of();
    }

    @Override
    public UUID getMemberId() {
        return null;
    }

    @Override
    public LoginState getLogin() {
        return login;
    }
}
