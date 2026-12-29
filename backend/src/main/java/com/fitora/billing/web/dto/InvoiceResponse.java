package com.fitora.billing.web.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.common.api.Money;

/**
 * {@code Invoice} of docs/api/billing.md#types.
 *
 * @param pdfUrl relative to {@code /api/v1}; the PDF itself is not served yet (M4-2 core)
 */
public record InvoiceResponse(
        UUID id,
        String number,
        InvoiceStatus status,
        InvoiceSource source,
        MemberRefResponse member,
        UUID branchId,
        String branchName,
        LocalDate issueDate,
        LocalDate dueDate,
        List<InvoiceItemResponse> items,
        Money subtotal,
        Money discountTotal,
        Money taxTotal,
        Money total,
        Money amountPaid,
        Money balanceDue,
        boolean overdue,
        String notes,
        List<InvoicePaymentResponse> payments,
        String pdfUrl,
        Instant createdAt) {
}
