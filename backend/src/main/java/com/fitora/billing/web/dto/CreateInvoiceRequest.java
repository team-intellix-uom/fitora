package com.fitora.billing.web.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fitora.billing.api.DiscountType;
import com.fitora.billing.service.InvoiceRules;

/**
 * Body of {@code POST /invoices}, a service invoice. Checked by {@link InvoiceRules}, which
 * reports every problem at once; numbers are {@link BigDecimal} so nothing is rounded first.
 */
public record CreateInvoiceRequest(UUID memberId, LocalDate issueDate, LocalDate dueDate,
        String notes, List<Line> lines) {

    /** One line of the body. */
    public record Line(String description, BigDecimal quantity, BigDecimal unitPrice,
            DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate) {
    }

    /** The body as {@link InvoiceRules} reads it. */
    public InvoiceRules.Draft toDraft() {
        return new InvoiceRules.Draft(memberId, issueDate, dueDate, notes, lines == null ? null
                : lines.stream().map(l -> l == null ? null : new InvoiceRules.DraftLine(
                        l.description(), l.quantity(), l.unitPrice(), l.discountType(),
                        l.discountValue(), l.taxRate())).toList());
    }
}
