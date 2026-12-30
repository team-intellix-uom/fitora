package com.fitora.billing.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.fitora.billing.domain.Invoice;
import com.fitora.billing.domain.InvoiceItem;
import com.fitora.billing.repository.InvoicePaymentRow;
import com.fitora.billing.service.BillingLookups.Lookups;
import com.fitora.billing.web.dto.InvoiceItemResponse;
import com.fitora.billing.web.dto.InvoicePaymentResponse;
import com.fitora.billing.web.dto.InvoiceResponse;
import com.fitora.billing.web.dto.InvoiceSummaryResponse;
import com.fitora.common.api.Money;
import com.fitora.common.api.PageResponse;

/**
 * Invoices as the API shows them, with member and branch names from {@link BillingLookups}.
 * {@code overdue} uses today in the business time zone.
 */
@Component
public class InvoiceViews {

    private final BillingLookups lookups;
    private final Clock clock;
    private final ZoneId zone;

    public InvoiceViews(BillingLookups lookups, Clock clock, ZoneId defaultBusinessZone) {
        this.lookups = lookups;
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    /** Today in the business time zone (Asia/Colombo). */
    public LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    public PageResponse<InvoiceSummaryResponse> page(Page<Invoice> page) {
        Lookups names = lookups(page.getContent());
        LocalDate today = today();
        return PageResponse.from(page, invoice -> summary(invoice, names, today));
    }

    public InvoiceResponse detail(Invoice invoice, List<InvoicePaymentRow> payments) {
        Lookups names = lookups(List.of(invoice));
        return new InvoiceResponse(invoice.getId(), invoice.getNumber(), invoice.getStatus(),
                invoice.getSource(), names.member(invoice.getMemberId()), invoice.getBranchId(),
                names.branchName(invoice.getBranchId()), invoice.getIssueDate(),
                invoice.getDueDate(), invoice.getItems().stream().map(InvoiceViews::item).toList(),
                invoice.getSubtotal(), invoice.getDiscountTotal(), invoice.getTaxTotal(),
                invoice.getTotal(), invoice.getAmountPaid(), invoice.balanceDue(),
                invoice.isOverdue(today()), invoice.getNotes(),
                payments.stream().map(p -> new InvoicePaymentResponse(p.paymentId(), p.number(),
                        p.method(), p.paidAt(), Money.of(p.amount()))).toList(),
                pdfUrl(invoice.getId()), invoice.getCreatedAt());
    }

    /** Where the PDF will be served, relative to {@code /api/v1}. */
    static String pdfUrl(UUID invoiceId) {
        return "/invoices/" + invoiceId + "/pdf";
    }

    private Lookups lookups(Collection<Invoice> invoices) {
        return lookups.of(invoices.stream().map(Invoice::getMemberId).toList(),
                invoices.stream().map(Invoice::getBranchId).toList());
    }

    private static InvoiceSummaryResponse summary(Invoice invoice, Lookups names,
            LocalDate today) {
        return new InvoiceSummaryResponse(invoice.getId(), invoice.getNumber(),
                invoice.getStatus(), invoice.getSource(), names.member(invoice.getMemberId()),
                invoice.getBranchId(), names.branchName(invoice.getBranchId()),
                invoice.getIssueDate(), invoice.getDueDate(), invoice.getTotal(),
                invoice.getAmountPaid(), invoice.balanceDue(), invoice.isOverdue(today));
    }

    private static InvoiceItemResponse item(InvoiceItem item) {
        return new InvoiceItemResponse(item.getId(), item.getDescription(), item.getQuantity(),
                item.getUnitPrice(), item.getDiscountType(), item.getDiscountValue(),
                item.getDiscountAmount(), item.getTaxRate(), item.getLineSubtotal(),
                item.getLineTax(), item.getLineTotal());
    }
}
