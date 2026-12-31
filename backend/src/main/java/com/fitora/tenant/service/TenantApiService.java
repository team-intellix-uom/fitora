package com.fitora.tenant.service;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.tenant.api.TenantApi;
import com.fitora.tenant.api.TenantInfo;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.domain.Tenant;
import com.fitora.tenant.repository.TenantRepository;

/** {@link TenantApi} for other modules. */
@Service
@Transactional(readOnly = true)
public class TenantApiService implements TenantApi {

    private final TenantRepository tenants;

    public TenantApiService(TenantRepository tenants) {
        this.tenants = tenants;
    }

    @Override
    public Optional<TenantInfo> findById(UUID tenantId) {
        return tenantId == null ? Optional.empty() : tenants.findById(tenantId).map(TenantApiService::info);
    }

    @Override
    public Optional<TenantInfo> findBySlug(String slug) {
        String normalized = FieldRules.lowerTrimToNull(slug);
        return normalized == null
                ? Optional.empty()
                : tenants.findBySlug(normalized).map(TenantApiService::info);
    }

    private static TenantInfo info(Tenant tenant) {
        return new TenantInfo(tenant.getId(), tenant.getName(), tenant.getSlug(),
                tenant.getStatus(), tenant.getTimezone(), tenant.getCurrency());
    }
}
