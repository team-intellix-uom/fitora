package com.fitora.billing.domain;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.UUID;

import com.fitora.common.api.Money;
import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** The part of a {@link Payment} that went to one invoice; saved with the payment. */
@Entity
@Table(name = "billing_payment_allocation")
public class PaymentAllocation extends TenantScopedEntity {

    @Id
    private UUID id;

    @Column(name = "invoice_id", nullable = false, updatable = false)
    private UUID invoiceId;

    @Column(nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    protected PaymentAllocation() {
    }

    PaymentAllocation(UUID id, UUID invoiceId, Money amount) {
        this.id = Objects.requireNonNull(id, "id");
        this.invoiceId = Objects.requireNonNull(invoiceId, "invoiceId");
        this.amount = Objects.requireNonNull(amount, "amount").amount();
    }

    public UUID getId() {
        return id;
    }

    public UUID getInvoiceId() {
        return invoiceId;
    }

    public Money getAmount() {
        return Money.of(amount);
    }
}
