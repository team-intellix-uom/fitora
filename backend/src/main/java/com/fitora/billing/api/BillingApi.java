package com.fitora.billing.api;

import java.util.UUID;

/**
 * The billing module's public API for other modules (docs/contracts.md). Everything is scoped to
 * the current tenant.
 *
 * <p>Errors are {@code com.fitora.common.api.ApiException}s with the codes of
 * docs/api/billing.md: {@code 400 VALIDATION_FAILED}, {@code 404 MEMBER_NOT_FOUND},
 * {@code 400 BRANCH_REQUIRED}.
 */
public interface BillingApi {

    /**
     * Issues an invoice in the caller's transaction, numbered {@code INV-<year>-<n>}. The amounts
     * come from {@link PricingCalculator}.
     */
    CreatedInvoice createInvoice(NewInvoice invoice);

    /** What {@code memberId} owes now. */
    MemberBalance balance(UUID memberId);
}
