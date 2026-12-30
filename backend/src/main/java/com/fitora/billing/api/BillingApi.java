package com.fitora.billing.api;

import java.util.Optional;
import java.util.UUID;

/**
 * The billing module's public API for other modules (docs/contracts.md,
 * docs/api/billing.md#module-api-billingapi). Everything is scoped to the current tenant. There
 * is no role check here: the calling endpoint (e.g. selling a membership) has its own.
 *
 * <p>Errors are {@code com.fitora.common.api.ApiException}s with the codes of
 * docs/api/billing.md: {@code 400 VALIDATION_FAILED} (with {@code fieldErrors} such as
 * {@code lines[0].discountValue}), {@code 400 BRANCH_REQUIRED}, {@code 404 MEMBER_NOT_FOUND}.
 */
public interface BillingApi {

    /**
     * Issues an invoice in the caller's transaction, numbered {@code INV-<year>-<n>}: when the
     * caller rolls back, the invoice and its number go too. The amounts come from
     * {@link PricingCalculator}.
     */
    CreatedInvoice createInvoice(NewInvoice invoice);

    /** What {@code memberId} owes now. */
    MemberBalance balance(UUID memberId);

    /** An invoice of the current tenant; empty for an unknown or another tenant's id. */
    Optional<InvoiceInfo> findInvoice(UUID invoiceId);
}
