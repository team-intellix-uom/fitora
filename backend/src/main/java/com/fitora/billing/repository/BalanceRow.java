package com.fitora.billing.repository;

import java.math.BigDecimal;
import java.time.LocalDate;

/** A member's open invoices summed up by {@link InvoiceRepository#balance}. */
public record BalanceRow(long openInvoiceCount, BigDecimal outstanding, BigDecimal overdueAmount,
        LocalDate oldestDueDate) {
}
