package com.fitora.billing.web.dto;

import java.time.Instant;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;
import com.fitora.common.api.Money;

/** {@code InvoicePaymentRef}: {@code amount} is the part allocated to this invoice. */
public record InvoicePaymentResponse(UUID paymentId, String number, PaymentMethod method,
        Instant paidAt, Money amount) {
}
