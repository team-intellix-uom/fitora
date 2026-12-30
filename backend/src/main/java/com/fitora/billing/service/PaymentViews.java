package com.fitora.billing.service;

import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.fitora.billing.domain.Payment;
import com.fitora.billing.repository.InvoiceNumberRow;
import com.fitora.billing.repository.InvoiceRepository;
import com.fitora.billing.service.BillingLookups.Lookups;
import com.fitora.billing.web.dto.PaymentResponse;
import com.fitora.common.api.PageResponse;
import com.fitora.common.api.TenantContext;

/**
 * Payments as the API shows them: member and branch names from {@link BillingLookups}, and the
 * numbers of the invoices they paid from one query per page.
 */
@Component
public class PaymentViews {

    private static final Comparator<PaymentResponse.Allocation> BY_INVOICE_NUMBER =
            Comparator.comparing(PaymentResponse.Allocation::invoiceNumber,
                    Comparator.nullsLast(Comparator.naturalOrder()));

    private final BillingLookups lookups;
    private final InvoiceRepository invoices;

    public PaymentViews(BillingLookups lookups, InvoiceRepository invoices) {
        this.lookups = lookups;
        this.invoices = invoices;
    }

    public PageResponse<PaymentResponse> page(Page<Payment> page) {
        Names names = names(page.getContent());
        return PageResponse.from(page, payment -> view(payment, names));
    }

    public PaymentResponse detail(Payment payment) {
        return view(payment, names(List.of(payment)));
    }

    /** Where the receipt PDF will be served, relative to {@code /api/v1}. */
    static String receiptPdfUrl(UUID paymentId) {
        return "/payments/" + paymentId + "/receipt.pdf";
    }

    private record Names(Lookups lookups, Map<UUID, String> invoiceNumbers) {
    }

    private Names names(Collection<Payment> payments) {
        List<UUID> invoiceIds = payments.stream()
                .flatMap(p -> p.getAllocations().stream())
                .map(a -> a.getInvoiceId())
                .distinct()
                .toList();
        Map<UUID, String> numbers = invoiceIds.isEmpty() ? Map.of()
                : invoices.findNumbers(TenantContext.requireTenantId(), invoiceIds).stream()
                        .collect(Collectors.toMap(InvoiceNumberRow::id, InvoiceNumberRow::number));
        return new Names(lookups.of(payments.stream().map(Payment::getMemberId).toList(),
                payments.stream().map(Payment::getBranchId).toList()), numbers);
    }

    private static PaymentResponse view(Payment payment, Names names) {
        return new PaymentResponse(payment.getId(), payment.getNumber(),
                names.lookups().member(payment.getMemberId()), payment.getBranchId(),
                names.lookups().branchName(payment.getBranchId()), payment.getMethod(),
                payment.getReference(), payment.getAmount(), payment.getPaidAt(),
                // By invoice number: allocations have no stored position.
                payment.getAllocations().stream()
                        .map(a -> new PaymentResponse.Allocation(a.getInvoiceId(),
                                names.invoiceNumbers().get(a.getInvoiceId()), a.getAmount()))
                        .sorted(BY_INVOICE_NUMBER)
                        .toList(),
                receiptPdfUrl(payment.getId()));
    }
}
