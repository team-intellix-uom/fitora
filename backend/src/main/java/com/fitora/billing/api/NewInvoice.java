package com.fitora.billing.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * An invoice another module issues, e.g. for a membership sale. Callers check their own limits
 * (such as a plan's maximum discount) first; billing checks only the ranges of
 * docs/api/billing.md#post-invoices--service-invoice.
 *
 * @param branchId a branch of the current tenant
 * @param sourceId the selling module's record (e.g. the membership), or {@code null}
 * @param notes at most 500 characters, or {@code null}
 * @param lines 1 to 50 lines
 */
public record NewInvoice(UUID memberId, UUID branchId, InvoiceSource source, UUID sourceId,
        LocalDate issueDate, LocalDate dueDate, String notes, List<NewInvoiceLine> lines) {

    public NewInvoice {
        lines = lines == null ? null : List.copyOf(lines);
    }
}
