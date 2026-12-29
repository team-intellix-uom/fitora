package com.fitora.billing.api;

/** What an invoice was issued for. {@code SERVICE} invoices are created in billing itself. */
public enum InvoiceSource {
    MEMBERSHIP,
    PT,
    CLASS,
    SERVICE
}
