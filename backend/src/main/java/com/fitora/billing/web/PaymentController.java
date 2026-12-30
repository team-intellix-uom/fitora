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

import com.fitora.billing.api.PaymentMethod;
import com.fitora.billing.service.PaymentQuery;
import com.fitora.billing.service.PaymentService;
import com.fitora.billing.web.dto.PaymentResponse;
import com.fitora.billing.web.dto.RecordPaymentRequest;
import com.fitora.common.api.PageResponse;

/**
 * Payments (docs/api/billing.md#payments): record one against a member's invoices, list them, and
 * show a receipt. A payment is taken at the {@code X-Branch-Id} branch.
 */
@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST', 'FINANCE')")
@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    static final String IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
    static final String REPLAYED_HEADER = "Idempotent-Replayed";

    private final PaymentService service;

    public PaymentController(PaymentService service) {
        this.service = service;
    }

    /**
     * {@code 201} with the payment; a retry with the same {@code Idempotency-Key} and body gets the
     * same payment again, marked {@code Idempotent-Replayed: true}.
     */
    @PostMapping
    public ResponseEntity<PaymentResponse> record(
            @RequestHeader(name = IDEMPOTENCY_KEY_HEADER, required = false) String key,
            @RequestHeader(name = InvoiceController.BRANCH_HEADER, required = false)
            String branchId,
            @RequestBody RecordPaymentRequest request) {
        PaymentService.Recorded recorded = service.record(key, branchId, request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(recorded.payment().id())
                .toUri();
        ResponseEntity.BodyBuilder response = ResponseEntity.created(location);
        if (recorded.replayed()) {
            response.header(REPLAYED_HEADER, "true");
        }
        return response.body(recorded.payment());
    }

    @GetMapping
    public PageResponse<PaymentResponse> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) PaymentMethod method,
            @RequestParam(required = false) UUID memberId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate to,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        return service.list(new PaymentQuery(search, method, memberId, from, to, branchId),
                PageParams.pageable(page, size, sort, PageParams.PAYMENT_SORTS,
                        Sort.Order.desc("paidAt")));
    }

    /** The id is read as text so that a malformed one is {@code 404 PAYMENT_NOT_FOUND} too. */
    @GetMapping("/{id}")
    public PaymentResponse get(@PathVariable String id) {
        return service.detail(id);
    }
}
