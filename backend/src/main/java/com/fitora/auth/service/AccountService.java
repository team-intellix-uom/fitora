package com.fitora.auth.service;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.auth.domain.Account;
import com.fitora.auth.domain.LoginState;
import com.fitora.auth.repository.PlatformUserRepository;
import com.fitora.auth.repository.UserRepository;

/** Gym and platform users behind one door. A {@code null} tenant means the platform. */
@Service
public class AccountService {

    private final UserRepository users;
    private final PlatformUserRepository platformUsers;
    private final Clock clock;

    public AccountService(UserRepository users, PlatformUserRepository platformUsers, Clock clock) {
        this.users = users;
        this.platformUsers = platformUsers;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Optional<Account> findByEmail(UUID tenantId, String normalizedEmail) {
        return tenantId == null
                ? platformUsers.findByEmail(normalizedEmail).map(Account.class::cast)
                : users.findByTenantIdAndEmail(tenantId, normalizedEmail).map(Account.class::cast);
    }

    @Transactional(readOnly = true)
    public Optional<Account> find(UUID tenantId, UUID id) {
        return tenantId == null
                ? platformUsers.findById(id).map(Account.class::cast)
                : users.findByIdAndTenantId(id, tenantId).map(Account.class::cast);
    }

    /** Counts a wrong password. Returns until when the account is now locked, if it is. */
    @Transactional
    public Optional<Instant> recordFailure(Account account) {
        LoginState login = lock(account);
        Instant now = now();
        login.recordFailure(now);
        return login.isLocked(now) ? Optional.of(login.getLockedUntil()) : Optional.empty();
    }

    /**
     * Records a sign-in, unless wrong passwords sent at the same time have locked the account:
     * then returns until when.
     */
    @Transactional
    public Optional<Instant> recordSuccess(Account account) {
        LoginState login = lock(account);
        Instant now = now();
        if (login.isLocked(now)) {
            return Optional.of(login.getLockedUntil());
        }
        login.recordSuccess(now);
        return Optional.empty();
    }

    private LoginState lock(Account account) {
        Optional<? extends Account> locked = account.getTenantId() == null
                ? platformUsers.lock(account.getId())
                : users.lock(account.getId(), account.getTenantId());
        return locked.orElseThrow(AuthErrors::invalidCredentials).getLogin();
    }

    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }
}
