package com.fitora.billing.api;

import java.util.UUID;

import com.fitora.common.api.Money;

/** The invoice {@link BillingApi#createInvoice} issued, e.g. {@code INV-2026-000001}. */
public record CreatedInvoice(UUID id, String number, Money total) {
}
