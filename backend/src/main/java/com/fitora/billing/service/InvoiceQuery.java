package com.fitora.billing.service;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;

/**
 * The filters of {@code GET /invoices}; every one is optional.
 *
 * @param search an invoice number, or a member's name or number
 * @param from first issue date, inclusive
 * @param to last issue date, inclusive
 * @param branchId a branch of this gym ({@code 404 BRANCH_NOT_FOUND} otherwise); none = every
 *     branch
 */
public record InvoiceQuery(String search, InvoiceStatus status, InvoiceSource source,
        UUID memberId, LocalDate from, LocalDate to, UUID branchId) {
}
