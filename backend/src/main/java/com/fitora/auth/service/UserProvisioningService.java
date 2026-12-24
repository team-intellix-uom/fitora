package com.fitora.auth.service;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.auth.api.NewUser;
import com.fitora.auth.api.Roles;
import com.fitora.auth.api.UserProvisioningApi;
import com.fitora.auth.domain.Emails;
import com.fitora.auth.domain.PasswordPolicy;
import com.fitora.auth.domain.User;
import com.fitora.auth.repository.UserRepository;
import com.fitora.common.api.ConflictException;
import com.fitora.tenant.api.BranchApi;

/** {@link UserProvisioningApi} for other modules. */
@Service
public class UserProvisioningService implements UserProvisioningApi {

    private final UserRepository users;
    private final BranchApi branches;
    private final PasswordEncoder passwords;
    private final Clock clock;

    public UserProvisioningService(UserRepository users, BranchApi branches,
            PasswordEncoder passwords, Clock clock) {
        this.users = users;
        this.branches = branches;
        this.passwords = passwords;
        this.clock = clock;
    }

    @Override
    @Transactional
    public UUID createUser(NewUser request) {
        List<PasswordPolicy.Violation> broken =
                PasswordPolicy.check(request.password(), request.email());
        if (!broken.isEmpty()) {
            throw AuthErrors.passwordPolicy(broken);
        }
        List<UUID> branchIds = request.role() == Roles.OWNER ? List.of()
                : request.branchIds().stream().distinct().toList();
        for (UUID branchId : branchIds) {
            if (!branches.isBranchOfTenant(request.tenantId(), branchId)) {
                throw AuthErrors.branchNotInTenant();
            }
        }
        if (users.existsByTenantIdAndEmail(request.tenantId(), Emails.normalize(request.email()))) {
            throw emailExists();
        }
        User user = new User(UUID.randomUUID(), request.tenantId(), request.email(),
                passwords.encode(request.password()), request.fullName().strip(), request.phone(),
                request.role(), branchIds, request.memberId(), false,
                clock.instant().truncatedTo(ChronoUnit.MICROS));
        try {
            return users.saveAndFlush(user).getId();
        } catch (DataIntegrityViolationException e) {
            // Someone else took the email since the check above.
            if (String.valueOf(e.getMessage()).contains("uq_users_tenant_email")) {
                throw emailExists();
            }
            throw e;
        }
    }

    private static ConflictException emailExists() {
        return new ConflictException("EMAIL_ALREADY_EXISTS", "Email already in use",
                "This email already belongs to a user of this gym.");
    }
}
