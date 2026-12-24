package com.fitora.auth.repository;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The {@code refresh_tokens} table. Plain JDBC rather than an entity: a token is found by its hash
 * before any tenant is known, and a platform admin's token has none.
 */
@Repository
public class RefreshTokenStore {

    /**
     * A stored token.
     *
     * @param tenantId {@code null} for a platform admin, whose {@code accountId} is then a
     *     {@code platform_users} id
     */
    public record StoredToken(UUID id, UUID familyId, UUID tenantId, UUID accountId,
            Instant expiresAt, boolean used, boolean revoked) {
    }

    private final JdbcClient jdbc;

    public RefreshTokenStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(UUID familyId, UUID tenantId, UUID accountId, String hash, Instant now,
            Instant expiresAt) {
        jdbc.sql("INSERT INTO refresh_tokens (family_id, tenant_id, user_id, platform_user_id,"
                + " token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
                .params(familyId, tenantId, tenantId == null ? null : accountId,
                        tenantId == null ? accountId : null, hash, utc(now), utc(expiresAt))
                .update();
    }

    /** Locks the token's row until the transaction ends, so it is exchanged only once. */
    public Optional<StoredToken> lockByHash(String hash) {
        return jdbc.sql("SELECT id, family_id, tenant_id,"
                + " COALESCE(user_id, platform_user_id) AS account_id, expires_at,"
                + " used_at IS NOT NULL AS used, revoked_at IS NOT NULL AS revoked"
                + " FROM refresh_tokens WHERE token_hash = ? FOR UPDATE")
                .param(hash)
                .query((rs, row) -> new StoredToken(rs.getObject("id", UUID.class),
                        rs.getObject("family_id", UUID.class),
                        rs.getObject("tenant_id", UUID.class),
                        rs.getObject("account_id", UUID.class),
                        rs.getObject("expires_at", OffsetDateTime.class).toInstant(),
                        rs.getBoolean("used"), rs.getBoolean("revoked")))
                .optional();
    }

    public void markUsed(UUID id, Instant now) {
        jdbc.sql("UPDATE refresh_tokens SET used_at = ? WHERE id = ?")
                .params(utc(now), id).update();
    }

    public void revokeFamily(UUID familyId, Instant now) {
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = ? WHERE family_id = ?"
                + " AND revoked_at IS NULL").params(utc(now), familyId).update();
    }

    public void revokeFamilyOf(String hash, Instant now) {
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = ? WHERE revoked_at IS NULL AND family_id ="
                + " (SELECT family_id FROM refresh_tokens WHERE token_hash = ?)")
                .params(utc(now), hash).update();
    }

    /** Ends every session of a gym's users. */
    public void revokeTenant(UUID tenantId, Instant now) {
        jdbc.sql("UPDATE refresh_tokens SET revoked_at = ? WHERE tenant_id = ?"
                + " AND revoked_at IS NULL").params(utc(now), tenantId).update();
    }

    /** Expired tokens are useless even for noticing reuse. */
    public void deleteExpired(UUID accountId, Instant now) {
        jdbc.sql("DELETE FROM refresh_tokens WHERE expires_at < ?"
                + " AND (user_id = ? OR platform_user_id = ?)")
                .params(utc(now), accountId, accountId).update();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
