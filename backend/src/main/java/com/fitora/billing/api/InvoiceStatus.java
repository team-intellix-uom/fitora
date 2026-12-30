package com.fitora.billing.api;

/** Follows from the amounts: nothing paid, part paid, or fully paid. */
public enum InvoiceStatus {
    ISSUED,
    PARTIALLY_PAID,
    PAID
}
