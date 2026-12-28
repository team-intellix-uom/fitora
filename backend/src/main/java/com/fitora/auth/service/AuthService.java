package com.fitora.auth.service;

import java.time.Clock;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.fitora.auth.domain.Account;
import com.fitora.auth.domain.Emails;
import com.fitora.auth.security.AuthPrincipal;
import com.fitora.auth.security.JwtService;
import com.fitora.auth.service.RefreshTokenService.Rotated;
import com.fitora.tenant.api.TenantApi;
import com.fitora.tenant.api.TenantInfo;

/**
 * Sign-in, refresh and sign-out (docs/api/auth.md#session-endpoints--apiv1auth). Not transactional
 * as a whole: a failed sign-in must still be counted, and BCrypt is too slow to hold a row lock.
 */
@Service
public class AuthService {

    /** @param tenant {@code null} for a platform admin */
    public record SignedIn(Account account, TenantInfo tenant, String accessToken,
            long expiresInSeconds, String refreshToken) {
    }

    private final TenantApi tenants;
    private final AccountService accounts;
    private final RefreshTokenService refreshTokens;
    private final JwtService jwt;
    private final PasswordEncoder passwords;
    private final Clock clock;
    /** Checked when there is no such account, so the answer takes as long as for a real one. */
    private final String dummyHash;

    public AuthService(TenantApi tenants, AccountService accounts,
            RefreshTokenService refreshTokens, JwtService jwt, PasswordEncoder passwords,
            Clock clock) {
        this.tenants = tenants;
        this.accounts = accounts;
        this.refreshTokens = refreshTokens;
        this.jwt = jwt;
        this.passwords = passwords;
        this.clock = clock;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    /** @param tenantSlug the gym, or blank for a platform admin */
    public SignedIn login(String tenantSlug, String email, String password) {
        boolean platform = tenantSlug == null || tenantSlug.isBlank();
        TenantInfo tenant = platform ? null : tenants.findBySlug(tenantSlug).orElse(null);
        Optional<Account> found = platform || tenant != null
                ? accounts.findByEmail(platform ? null : tenant.id(), Emails.normalize(email))
                : Optional.empty();
        if (found.isEmpty()) {
            passwords.matches(password, dummyHash);
            throw AuthErrors.invalidCredentials();
        }
        Account account = found.get();
        if (account.getLogin().isLocked(clock.instant())) {
            throw AuthErrors.accountLocked(account.getLogin().getLockedUntil());
        }
        if (!passwords.matches(password, account.getLogin().getPasswordHash())) {
            throw accounts.recordFailure(account)
                    .map(AuthErrors::accountLocked)
                    .orElseGet(AuthErrors::invalidCredentials);
        }
        // Only someone with the right password learns why the account can't be used.
        requireUsable(account, tenant);
        accounts.recordSuccess(account).ifPresent(until -> {
            throw AuthErrors.accountLocked(until);
        });
        return signedIn(account, tenant, refreshTokens.start(account));
    }

    /** @param refreshToken the cookie's value, or {@code null} */
    public SignedIn refresh(String refreshToken) {
        Rotated rotated = Optional.ofNullable(refreshToken).flatMap(refreshTokens::rotate)
                .orElseThrow(AuthErrors::refreshInvalid);
        Account account = accounts.find(rotated.tenantId(), rotated.accountId())
                .orElseThrow(AuthErrors::refreshInvalid);
        TenantInfo tenant = tenantOf(account);
        try {
            requireUsable(account, tenant);
        } catch (RuntimeException e) {
            refreshTokens.revoke(rotated.token());
            throw e;
        }
        return signedIn(account, tenant, rotated.token());
    }

    /** @param refreshToken the cookie's value, or {@code null} */
    public void logout(String refreshToken) {
        if (refreshToken != null) {
            refreshTokens.revoke(refreshToken);
        }
    }

    /** The account's gym; {@code null} for a platform admin. */
    public TenantInfo tenantOf(Account account) {
        return account.getTenantId() == null ? null
                : tenants.findById(account.getTenantId()).orElseThrow();
    }

    private static void requireUsable(Account account, TenantInfo tenant) {
        if (!account.getLogin().isEnabled()) {
            throw AuthErrors.accountDisabled();
        }
        if (tenant != null && !tenant.operational()) {
            throw AuthErrors.tenantNotOperational();
        }
    }

    private SignedIn signedIn(Account account, TenantInfo tenant, String refreshToken) {
        String accessToken = jwt.issue(new AuthPrincipal(account.getId(), account.getTenantId(),
                account.getRole(), account.getAllowedBranchIds()));
        return new SignedIn(account, tenant, accessToken, jwt.ttl().toSeconds(), refreshToken);
    }
}
