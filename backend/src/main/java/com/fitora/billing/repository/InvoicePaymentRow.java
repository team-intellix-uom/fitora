package com.fitora.billing.repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;

/** A payment as seen from one invoice: {@code amount} is the part allocated to that invoice. */
public record InvoicePaymentRow(UUID paymentId, String number, PaymentMethod method,
        Instant paidAt, BigDecimal amount) {
}
