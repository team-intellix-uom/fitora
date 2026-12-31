package com.fitora.tenant.service;

import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.PlanCode;

/**
 * A validated {@code POST /platform/tenants} body (docs/api/tenant.md).
 *
 * @param currency {@code null} means {@link CurrencyCode#DEFAULT}
 */
public record NewTenant(
        String name,
        String slug,
        String contactPhone,
        String address,
        String ownerFullName,
        String ownerEmail,
        String ownerPhone,
        PlanCode plan,
        boolean startTrial,
        CurrencyCode currency) {
}
