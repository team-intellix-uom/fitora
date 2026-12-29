package com.fitora.billing.web;

import java.net.URI;
import java.time.LocalDate;
import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.service.InvoiceQuery;
import com.fitora.billing.service.InvoiceService;
import com.fitora.billing.web.dto.CreateInvoiceRequest;
import com.fitora.billing.web.dto.InvoiceResponse;
import com.fitora.billing.web.dto.InvoiceSummaryResponse;
import com.fitora.common.api.PageResponse;

/**
 * Invoices (docs/api/billing.md#invoices): list, detail and service invoices. The tenant comes
 * from the access token; a service invoice is issued at the {@code X-Branch-Id} branch.
 */
@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST', 'FINANCE')")
@RestController
@RequestMapping("/api/v1/invoices")
public class InvoiceController {

    static final String BRANCH_HEADER = "X-Branch-Id";

    private final InvoiceService service;

    public InvoiceController(InvoiceService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<InvoiceSummaryResponse> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) InvoiceStatus status,
            @RequestParam(required = false) InvoiceSource source,
            @RequestParam(required = false) UUID memberId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate to,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        return service.list(new InvoiceQuery(search, status, source, memberId, from, to, branchId),
                PageParams.pageable(page, size, sort, PageParams.INVOICE_SORTS,
                        Sort.Order.desc("issueDate")));
    }

    /** The id is read as text so that a malformed one is {@code 404 INVOICE_NOT_FOUND} too. */
    @GetMapping("/{id}")
    public InvoiceResponse get(@PathVariable String id) {
        return service.detail(id);
    }

    @PostMapping
    public ResponseEntity<InvoiceResponse> create(
            @RequestHeader(name = BRANCH_HEADER, required = false) String branchId,
            @RequestBody CreateInvoiceRequest request) {
        InvoiceResponse created = service.createServiceInvoice(branchId, request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }
}
