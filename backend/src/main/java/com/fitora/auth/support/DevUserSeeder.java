package com.fitora.auth.support;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.auth.api.Roles;
import com.fitora.auth.domain.PlatformUser;
import com.fitora.auth.domain.User;
import com.fitora.auth.repository.PlatformUserRepository;
import com.fitora.auth.repository.UserRepository;
import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;
import com.fitora.tenant.api.TenantApi;

/**
 * Profile {@code dev} only: sign-in accounts for the tenant module's demo gyms and one super admin
 * (docs/api/auth.md#dev-accounts), with the passwords of {@code application-dev.yml}. The Atlas and
 * platform ids are those of the frontend's mock users. An account is added only if it is missing.
 */
@Component
@Profile("dev")
public class DevUserSeeder {

    private static final Logger LOG = LoggerFactory.getLogger(DevUserSeeder.class);

    private final UserRepository users;
    private final PlatformUserRepository platformUsers;
    private final TenantApi tenants;
    private final BranchApi branches;
    private final PasswordEncoder passwords;
    private final Clock clock;
    private final String superAdminPassword;
    private final String ownerPassword;
    private final String receptionistPassword;
    private final String trainerPassword;

    public DevUserSeeder(UserRepository users, PlatformUserRepository platformUsers,
            TenantApi tenants, BranchApi branches, PasswordEncoder passwords, Clock clock,
            @Value("${fitora.auth.dev-accounts.super-admin-password}") String superAdminPassword,
            @Value("${fitora.auth.dev-accounts.owner-password}") String ownerPassword,
            @Value("${fitora.auth.dev-accounts.receptionist-password}") String receptionistPassword,
            @Value("${fitora.auth.dev-accounts.trainer-password}") String trainerPassword) {
        this.users = users;
        this.platformUsers = platformUsers;
        this.tenants = tenants;
        this.branches = branches;
        this.passwords = passwords;
        this.clock = clock;
        this.superAdminPassword = superAdminPassword;
        this.ownerPassword = ownerPassword;
        this.receptionistPassword = receptionistPassword;
        this.trainerPassword = trainerPassword;
    }

    /** After the application runners, one of which adds the gyms. */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void seed() {
        if (platformUsers.findByEmail("admin@fitora.lk").isEmpty()) {
            platformUsers.save(new PlatformUser(id("00000000-0000-0000-0000-000000000001"),
                    "admin@fitora.lk", passwords.encode(superAdminPassword), "Fitora Operator",
                    null, true, now()));
        }
        gym("atlas-fitness", "atlasfitness.lk", "00000000-0000-0000-0000-00000000000",
                "Nimal Perera", "Dilini Fernando", "Kasun Jayasuriya");
        gym("pulse-studio", "pulsestudio.lk", "00000000-0000-0000-0001-00000000000",
                "Ayesha Ranasinghe", "Ishan Wijesinghe", "Malsha Herath");
        LOG.info("Dev seed: demo accounts are ready (docs/api/auth.md#dev-accounts)");
    }

    /** All three work in every branch of the gym. */
    private void gym(String slug, String domain, String idPrefix, String owner, String receptionist,
            String trainer) {
        tenants.findBySlug(slug).ifPresent(tenant -> {
            List<UUID> all;
            try (TenantContext.Scope ignored = TenantContext.enter(tenant.id())) {
                all = branches.listBranches().stream().map(BranchSummary::id).toList();
            }
            if (all.isEmpty()) {
                return;
            }
            UUID tenantId = tenant.id();
            user(id(idPrefix + 2), tenantId, "owner@" + domain, ownerPassword, owner, Roles.OWNER,
                    List.of());
            user(id(idPrefix + 3), tenantId, "reception@" + domain, receptionistPassword,
                    receptionist, Roles.RECEPTIONIST, all);
            user(id(idPrefix + 4), tenantId, "trainer@" + domain, trainerPassword, trainer,
                    Roles.TRAINER, all);
        });
    }

    private void user(UUID id, UUID tenantId, String email, String password, String fullName,
            Roles role, List<UUID> branchIds) {
        if (!users.existsByTenantIdAndEmail(tenantId, email)) {
            users.save(new User(id, tenantId, email, passwords.encode(password), fullName, null,
                    role, branchIds, null, true, now()));
        }
    }

    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }

    private static UUID id(String value) {
        return UUID.fromString(value);
    }
}
