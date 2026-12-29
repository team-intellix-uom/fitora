package com.fitora.billing.api;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.common.api.Money;

/**
 * What a member owes over their open ({@code ISSUED} and {@code PARTIALLY_PAID}) invoices.
 *
 * @param overdueAmount the part of {@code outstanding} whose due date is before today
 *        (Asia/Colombo)
 * @param oldestDueDate of the open invoices, or {@code null} when none is open
 */
public record MemberBalance(UUID memberId, Money outstanding, Money overdueAmount,
        int openInvoiceCount, LocalDate oldestDueDate) {
}
