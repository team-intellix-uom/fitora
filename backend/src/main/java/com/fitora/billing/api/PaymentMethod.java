package com.fitora.billing.api;

/** How a payment was taken. Every method except {@code CASH} needs a reference. */
public enum PaymentMethod {
    CASH,
    CARD,
    BANK_TRANSFER,
    ONLINE
}
