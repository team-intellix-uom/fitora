package com.fitora.auth.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.fitora.auth.config.AuthProperties;
import com.fitora.auth.domain.Account;
import com.fitora.auth.repository.RefreshTokenStore;
import com.fitora.auth.repository.RefreshTokenStore.StoredToken;
import com.fitora.tenant.events.TenantStatusChangedEvent;

/**
 * Refresh tokens: random, stored hashed, exchanged for a new one on each use. Using one twice means
 * it leaked, so it ends the whole session (its family).
 */
@Service
public class RefreshTokenService {

    private static final int TOKEN_BYTES = 32;

    /** A fresh token and whose it is ({@code tenantId} null: a platform admin). */
    record Rotated(String token, UUID tenantId, UUID accountId) {
    }

    private final RefreshTokenStore store;
    private final AuthProperties properties;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public RefreshTokenService(RefreshTokenStore store, AuthProperties properties, Clock clock) {
        this.store = store;
        this.properties = properties;
        this.clock = clock;
    }

    /** Starts a session and returns its first token. */
    @Transactional
    public String start(Account account) {
        Instant now = clock.instant();
        store.deleteExpired(account.getId(), now);
        return issue(UUID.randomUUID(), account.getTenantId(), account.getId(), now);
    }

    /** Exchanges {@code token}; empty when it is unknown, expired, revoked or already used. */
    @Transactional
    Optional<Rotated> rotate(String token) {
        Instant now = clock.instant();
        StoredToken stored = store.lockByHash(hash(token)).orElse(null);
        if (stored == null || stored.revoked() || !now.isBefore(stored.expiresAt())) {
            return Optional.empty();
        }
        if (stored.used()) {
            store.revokeFamily(stored.familyId(), now);
            return Optional.empty();
        }
        store.markUsed(stored.id(), now);
        String next = issue(stored.familyId(), stored.tenantId(), stored.accountId(), now);
        return Optional.of(new Rotated(next, stored.tenantId(), stored.accountId()));
    }

    /** Ends the session of {@code token}; nothing happens if there is none. */
    @Transactional
    public void revoke(String token) {
        store.revokeFamilyOf(hash(token), clock.instant());
    }

    /** A gym that is suspended or cancelled signs its users out, in the same transaction. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onTenantStatusChanged(TenantStatusChangedEvent event) {
        if (!event.status().isOperational()) {
            store.revokeTenant(event.tenantId(), clock.instant());
        }
    }

    private String issue(UUID familyId, UUID tenantId, UUID accountId, Instant now) {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        store.insert(familyId, tenantId, accountId, hash(token), now,
                now.plus(properties.refreshTokenTtl()));
        return token;
    }

    /** Plain SHA-256 is enough for a 256-bit random value. */
    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
