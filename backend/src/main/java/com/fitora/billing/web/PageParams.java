package com.fitora.billing.web;

import java.util.Locale;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import com.fitora.billing.service.BillingErrors;
import com.fitora.common.web.GlobalExceptionHandler;

/**
 * {@code page}, {@code size} and {@code sort} of the billing lists (docs/api/billing.md):
 * {@code page} from 0, {@code size} 1 to {@value #MAX_SIZE} (default {@value #DEFAULT_SIZE}).
 * Members are stored as ids, so lists sort by invoice fields only.
 */
final class PageParams {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;

    /** Fields {@code GET /invoices} may sort by. */
    static final Set<String> INVOICE_SORTS = Set.of("issueDate", "dueDate", "number", "total",
            "status");

    /** Fields {@code GET /payments} may sort by. */
    static final Set<String> PAYMENT_SORTS = Set.of("paidAt", "number", "amount");

    private PageParams() {
    }

    /**
     * {@code sort} as {@code field[,asc|desc]} among {@code sortable}; {@code defaultSort} when
     * absent. Ties are broken by invoice number in the same direction, then id.
     *
     * @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED}
     */
    static Pageable pageable(Integer page, Integer size, String sort, Set<String> sortable,
            Sort.Order defaultSort) {
        Sort.Order order = defaultSort;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.strip().split(",");
            String field = parts[0].strip();
            String dir = parts.length > 1 ? parts[1].strip().toLowerCase(Locale.ROOT) : "asc";
            if (parts.length > 2 || !sortable.contains(field)
                    || !(dir.equals("asc") || dir.equals("desc"))) {
                throw BillingErrors.validation("sort", GlobalExceptionHandler.INVALID,
                        "sort must be one of " + String.join(", ", sortable.stream().sorted()
                                .toList()) + ", optionally with ,asc or ,desc.");
            }
            order = new Sort.Order(dir.equals("asc") ? Sort.Direction.ASC : Sort.Direction.DESC,
                    field);
        }
        return PageRequest.of(page(page), size(size), withTieBreak(order));
    }

    /** A fixed order, e.g. a member's invoices oldest due first. */
    static Pageable pageable(Integer page, Integer size, Sort.Order order) {
        return PageRequest.of(page(page), size(size), withTieBreak(order));
    }

    private static Sort withTieBreak(Sort.Order order) {
        Sort sort = Sort.by(order);
        if (!order.getProperty().equals("number")) {
            sort = sort.and(Sort.by(order.getDirection(), "number"));
        }
        return sort.and(Sort.by("id"));
    }

    private static int page(Integer page) {
        int p = page == null ? 0 : page;
        if (p < 0) {
            throw BillingErrors.validation("page", GlobalExceptionHandler.OUT_OF_RANGE,
                    "page must be 0 or more.");
        }
        return p;
    }

    private static int size(Integer size) {
        int s = size == null ? DEFAULT_SIZE : size;
        if (s < 1 || s > MAX_SIZE) {
            throw BillingErrors.validation("size", GlobalExceptionHandler.OUT_OF_RANGE,
                    "size must be between 1 and " + MAX_SIZE + ".");
        }
        return s;
    }
}
