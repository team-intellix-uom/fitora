package com.fitora.billing.web.dto;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.common.api.Money;

/** {@code InvoiceSummary} of docs/api/billing.md#types. */
public record InvoiceSummaryResponse(
        UUID id,
        String number,
        InvoiceStatus status,
        InvoiceSource source,
        MemberRefResponse member,
        UUID branchId,
        String branchName,
        LocalDate issueDate,
        LocalDate dueDate,
        Money total,
        Money amountPaid,
        Money balanceDue,
        boolean overdue) {
}
