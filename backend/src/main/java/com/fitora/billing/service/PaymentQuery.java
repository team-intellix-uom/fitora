package com.fitora.billing.service;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;

/**
 * The filters of {@code GET /payments}; every one is optional.
 *
 * @param search a receipt number, a reference, or a member's name or number
 * @param from first business date of {@code paidAt} (Asia/Colombo), inclusive
 * @param to last business date of {@code paidAt}, inclusive
 * @param branchId a branch of this gym ({@code 404 BRANCH_NOT_FOUND} otherwise); none = every
 *     branch
 */
public record PaymentQuery(String search, PaymentMethod method, UUID memberId, LocalDate from,
        LocalDate to, UUID branchId) {
}
