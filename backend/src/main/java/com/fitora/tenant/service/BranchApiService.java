package com.fitora.tenant.service;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.repository.BranchRepository;

/** {@link BranchApi} for other modules. */
@Service
@Transactional(readOnly = true)
public class BranchApiService implements BranchApi {

    private final BranchRepository branches;

    public BranchApiService(BranchRepository branches) {
        this.branches = branches;
    }

    @Override
    public boolean isBranchOfTenant(UUID tenantId, UUID branchId) {
        return tenantId != null && branchId != null
                && branches.existsByIdAndTenantId(branchId, tenantId);
    }

    @Override
    public boolean isBranchOfCurrentTenant(UUID branchId) {
        return isBranchOfTenant(TenantContext.requireTenantId(), branchId);
    }

    @Override
    public Optional<BranchSummary> findBranch(UUID branchId) {
        UUID tenantId = TenantContext.requireTenantId();
        if (branchId == null) {
            return Optional.empty();
        }
        return branches.findByIdAndTenantId(branchId, tenantId).map(BranchApiService::summary);
    }

    @Override
    public Map<UUID, BranchSummary> findBranches(Collection<UUID> branchIds) {
        UUID tenantId = TenantContext.requireTenantId();
        List<UUID> ids = branchIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        return branches.findByTenantIdAndIdIn(tenantId, ids).stream()
                .map(BranchApiService::summary)
                .collect(Collectors.toUnmodifiableMap(BranchSummary::id, Function.identity()));
    }

    @Override
    public List<BranchSummary> listBranches() {
        return branches.findAllOfTenant(TenantContext.requireTenantId()).stream()
                .map(BranchApiService::summary)
                .toList();
    }

    private static BranchSummary summary(Branch branch) {
        return new BranchSummary(branch.getId(), branch.getName(), branch.getCode(),
                branch.getTimezone(), branch.isActive());
    }
}
