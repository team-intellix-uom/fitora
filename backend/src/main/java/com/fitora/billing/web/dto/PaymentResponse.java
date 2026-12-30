package com.fitora.billing.web.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;
import com.fitora.common.api.Money;

/**
 * {@code Payment} of docs/api/billing.md#types: a receipt and the invoices it paid.
 *
 * @param receiptPdfUrl relative to {@code /api/v1}; the PDF itself is not served yet (M4-2 core)
 */
public record PaymentResponse(
        UUID id,
        String number,
        MemberRefResponse member,
        UUID branchId,
        String branchName,
        PaymentMethod method,
        String reference,
        Money amount,
        Instant paidAt,
        List<Allocation> allocations,
        String receiptPdfUrl) {

    /** {@code PaymentAllocation}: the part of the payment that went to one invoice. */
    public record Allocation(UUID invoiceId, String invoiceNumber, Money amount) {
    }
}
