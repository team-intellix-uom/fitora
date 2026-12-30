package com.fitora.billing.api;

import java.util.UUID;

import com.fitora.common.api.Money;

/** An invoice's amounts as another module needs them, e.g. a membership's {@code balanceDue}. */
public record InvoiceInfo(UUID id, String number, InvoiceStatus status, Money total,
        Money amountPaid, Money balanceDue) {
}
