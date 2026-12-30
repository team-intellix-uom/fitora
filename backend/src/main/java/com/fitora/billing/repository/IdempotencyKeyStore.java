package com.fitora.billing.repository;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The {@code Idempotency-Key}s of recorded payments ({@code billing_idempotency_key}), kept for
 * {@link #RETENTION}. Plain JDBC: claiming needs {@code INSERT ... ON CONFLICT DO NOTHING}.
 *
 * <p>Use it inside the transaction that records the payment: {@link #claim} first, then write the
 * payment with the claimed id. If the transaction fails, the claim is rolled back with it and the
 * key can be used again.
 */
@Repository
public class IdempotencyKeyStore {

    /** How long a key is remembered after its payment (docs/api/billing.md#post-payments). */
    public static final Duration RETENTION = Duration.ofHours(24);

    /** A key that is in use. */
    public record StoredKey(String requestHash, UUID paymentId, Instant createdAt) {
    }

    private final JdbcTemplate jdbc;

    public IdempotencyKeyStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Claims {@code key} for the payment {@code paymentId}, which is written later in the same
     * transaction (the foreign key is checked at commit). A claim older than {@link #RETENTION} is
     * forgotten first.
     *
     * <p>While another transaction holds an uncommitted claim of the same key, this waits until
     * that transaction ends. It then succeeds if the other rolled back, and fails if it committed.
     *
     * @return {@code true} when this transaction now owns the key; {@code false} when a committed
     *         claim exists, see {@link #find}
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean claim(UUID tenantId, UUID key, String requestHash, UUID paymentId,
            Instant now) {
        jdbc.update("DELETE FROM billing_idempotency_key"
                + " WHERE tenant_id = ? AND idempotency_key = ? AND created_at < ?",
                tenantId, key, Timestamp.from(now.minus(RETENTION)));
        int inserted = jdbc.update("INSERT INTO billing_idempotency_key"
                + " (id, tenant_id, idempotency_key, request_hash, payment_id, created_at)"
                + " VALUES (?, ?, ?, ?, ?, ?)"
                + " ON CONFLICT (tenant_id, idempotency_key) DO NOTHING",
                UUID.randomUUID(), tenantId, key, requestHash, paymentId, Timestamp.from(now));
        return inserted == 1;
    }

    /** The claim of {@code key}, whatever its age. */
    public Optional<StoredKey> find(UUID tenantId, UUID key) {
        return jdbc.query("SELECT request_hash, payment_id, created_at"
                + " FROM billing_idempotency_key WHERE tenant_id = ? AND idempotency_key = ?",
                (rs, n) -> new StoredKey(rs.getString(1), rs.getObject(2, UUID.class),
                        rs.getTimestamp(3).toInstant()),
                tenantId, key).stream().findFirst();
    }
}
