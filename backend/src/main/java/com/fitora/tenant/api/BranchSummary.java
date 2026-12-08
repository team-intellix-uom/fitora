package com.fitora.tenant.api;

import java.util.UUID;

/**
 * A branch as other modules see it.
 *
 * @param code short code, unique in the tenant, e.g. {@code CMB}
 * @param timezone IANA zone of the branch's business dates
 * @param active inactive branches still exist (and own their history) but take no new work; the
 *     caller decides what that means for its records
 */
public record BranchSummary(UUID id, String name, String code, String timezone, boolean active) {
}
