package com.fitora.tenant.api;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * The tenant module's public API for branches (docs/contracts.md). Use it to check an
 * {@code X-Branch-Id} or a {@code branchId} from a request, and to show branch names.
 *
 * <p>Methods without a {@code tenantId} work on the current tenant ({@code TenantContext}) and
 * throw {@link IllegalStateException} when none is bound. A branch of another tenant is never
 * found. Active and inactive branches are both returned; see {@link BranchSummary#active()}.
 */
public interface BranchApi {

    /** Whether {@code branchId} is a branch of {@code tenantId}; {@code false} for nulls. */
    boolean isBranchOfTenant(UUID tenantId, UUID branchId);

    /** Whether {@code branchId} is a branch of the current tenant; {@code false} for null. */
    boolean isBranchOfCurrentTenant(UUID branchId);

    /** A branch of the current tenant; empty for null, unknown or another tenant's. */
    Optional<BranchSummary> findBranch(UUID branchId);

    /**
     * The branches of the current tenant among {@code branchIds}, by id. Unknown ids, other
     * tenants' ids and nulls are left out.
     */
    Map<UUID, BranchSummary> findBranches(Collection<UUID> branchIds);

    /** Every branch of the current tenant, by name. */
    List<BranchSummary> listBranches();
}
