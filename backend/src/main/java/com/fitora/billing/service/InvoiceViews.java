package com.fitora.billing.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.fitora.billing.domain.Invoice;
import com.fitora.billing.domain.InvoiceItem;
import com.fitora.billing.repository.InvoicePaymentRow;
import com.fitora.billing.web.dto.InvoiceItemResponse;
import com.fitora.billing.web.dto.InvoicePaymentResponse;
import com.fitora.billing.web.dto.InvoiceResponse;
import com.fitora.billing.web.dto.InvoiceSummaryResponse;
import com.fitora.billing.web.dto.MemberRefResponse;
import com.fitora.common.api.Money;
import com.fitora.common.api.PageResponse;
import com.fitora.member.api.MemberApi;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/**
 * Invoices as the API shows them. Billing stores members and branches as ids only, so names come
 * from {@link MemberApi} (once per member on a page; there is no batch lookup yet) and
 * {@link BranchApi} (one call per page). {@code overdue} uses today in the business time zone.
 */
@Component
public class InvoiceViews {

    /** Shown when the member module no longer knows the member. */
    static final String UNKNOWN_MEMBER = "Unknown member";

    private final MemberApi members;
    private final BranchApi branches;
    private final Clock clock;
    private final ZoneId zone;

    public InvoiceViews(MemberApi members, BranchApi branches, Clock clock,
            ZoneId defaultBusinessZone) {
        this.members = members;
        this.branches = branches;
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    /** Today in the business time zone (Asia/Colombo). */
    public LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    public PageResponse<InvoiceSummaryResponse> page(Page<Invoice> page) {
        Lookups lookups = lookups(page.getContent());
        LocalDate today = today();
        return PageResponse.from(page, invoice -> summary(invoice, lookups, today));
    }

    public InvoiceResponse detail(Invoice invoice, List<InvoicePaymentRow> payments) {
        Lookups lookups = lookups(List.of(invoice));
        return new InvoiceResponse(invoice.getId(), invoice.getNumber(), invoice.getStatus(),
                invoice.getSource(), lookups.member(invoice.getMemberId()), invoice.getBranchId(),
                lookups.branchName(invoice.getBranchId()), invoice.getIssueDate(),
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

    private static InvoiceSummaryResponse summary(Invoice invoice, Lookups lookups,
            LocalDate today) {
        return new InvoiceSummaryResponse(invoice.getId(), invoice.getNumber(),
                invoice.getStatus(), invoice.getSource(), lookups.member(invoice.getMemberId()),
                invoice.getBranchId(), lookups.branchName(invoice.getBranchId()),
                invoice.getIssueDate(), invoice.getDueDate(), invoice.getTotal(),
                invoice.getAmountPaid(), invoice.balanceDue(), invoice.isOverdue(today));
    }

    private static InvoiceItemResponse item(InvoiceItem item) {
        return new InvoiceItemResponse(item.getId(), item.getDescription(), item.getQuantity(),
                item.getUnitPrice(), item.getDiscountType(), item.getDiscountValue(),
                item.getDiscountAmount(), item.getTaxRate(), item.getLineSubtotal(),
                item.getLineTax(), item.getLineTotal());
    }

    private Lookups lookups(Collection<Invoice> invoices) {
        Map<UUID, MemberRefResponse> memberRefs = new HashMap<>();
        for (Invoice invoice : invoices) {
            memberRefs.computeIfAbsent(invoice.getMemberId(), this::memberRef);
        }
        Map<UUID, BranchSummary> branchById = branches.findBranches(
                invoices.stream().map(Invoice::getBranchId).distinct().toList());
        return new Lookups(memberRefs, branchById);
    }

    private MemberRefResponse memberRef(UUID memberId) {
        return members.getSummary(memberId)
                .map(m -> new MemberRefResponse(m.id(), m.memberNumber(), m.fullName()))
                .orElseGet(() -> new MemberRefResponse(memberId, null, UNKNOWN_MEMBER));
    }

    private record Lookups(Map<UUID, MemberRefResponse> members,
            Map<UUID, BranchSummary> branches) {

        MemberRefResponse member(UUID memberId) {
            return members.get(memberId);
        }

        String branchName(UUID branchId) {
            BranchSummary branch = branches.get(branchId);
            return branch == null ? null : branch.name();
        }
    }
}
