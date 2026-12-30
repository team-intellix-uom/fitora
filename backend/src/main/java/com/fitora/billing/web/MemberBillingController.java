package com.fitora.billing.web;

import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.billing.api.MemberBalance;
import com.fitora.billing.service.InvoiceService;
import com.fitora.billing.web.dto.InvoiceSummaryResponse;
import com.fitora.common.api.PageResponse;

/**
 * A member's invoices and balance (docs/api/billing.md#get-membersmemberidinvoices). Served by
 * billing under the member's path; the member module's own controller is not involved. The
 * member id is read as text so that a malformed one is {@code 404 MEMBER_NOT_FOUND} too.
 */
@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST', 'FINANCE')")
@RestController
@RequestMapping("/api/v1/members/{memberId}")
public class MemberBillingController {

    private final InvoiceService service;

    public MemberBillingController(InvoiceService service) {
        this.service = service;
    }

    /** Oldest due first, the order payments are allocated in. */
    @GetMapping("/invoices")
    public PageResponse<InvoiceSummaryResponse> invoices(@PathVariable String memberId,
            @RequestParam(defaultValue = "false") boolean open,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return service.memberInvoices(memberId, open,
                PageParams.pageable(page, size, Sort.Order.asc("dueDate")));
    }

    @GetMapping("/balance")
    public MemberBalance balance(@PathVariable String memberId) {
        return service.memberBalance(memberId);
    }
}
