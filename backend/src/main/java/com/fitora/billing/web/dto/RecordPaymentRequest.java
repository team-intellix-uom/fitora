package com.fitora.billing.web.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;

/**
 * Body of {@code POST /payments}. Checked by {@code PaymentRules}, which reports every problem at
 * once; amounts are {@link BigDecimal} so nothing is rounded first.
 */
public record RecordPaymentRequest(UUID memberId, PaymentMethod method, BigDecimal amount,
        String reference, List<Allocation> allocations) {

    /** How much of the payment goes to one invoice. */
    public record Allocation(UUID invoiceId, BigDecimal amount) {
    }
}
