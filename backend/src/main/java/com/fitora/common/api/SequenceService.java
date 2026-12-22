package com.fitora.common.api;

/**
 * Readable, gap-free numbers per tenant (from {@link TenantContext}):
 *
 * <ul>
 *   <li>{@code next("MEM")}: {@code MEM-000001}, {@code MEM-000002}, ... never restarts.
 *   <li>{@code next("INV")}, {@code next("RCPT")}: {@code INV-2026-000001}; restarts at 1 each
 *       business year (Asia/Colombo).
 * </ul>
 *
 * <p>The number belongs to the caller's transaction: call it inside the transaction that saves
 * the record, so a rollback gives the number back. Concurrent callers of the same tenant and
 * prefix wait for each other, so numbers are never repeated.
 */
public interface SequenceService {

    /**
     * The next number for {@code prefix} (2 to 10 upper-case letters).
     *
     * @throws IllegalArgumentException for a malformed prefix
     * @throws IllegalStateException    when no tenant is bound
     */
    String next(String prefix);
}
