package com.fitora.billing.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.hibernate.annotations.BatchSize;
import org.springframework.data.domain.Persistable;

import com.fitora.billing.api.PaymentMethod;
import com.fitora.common.api.Money;
import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

/**
 * A payment a member made, numbered as a receipt, and how it is split over their invoices. The
 * service records it together with {@link Invoice#applyPayment} on each invoice, in one
 * transaction. The allocations add up to {@code amount}.
 */
@Entity
@Table(name = "billing_payment")
public class Payment extends TenantScopedEntity implements Persistable<UUID> {

    @Id
    private UUID id;

    @Column(nullable = false, updatable = false, length = 20)
    private String number;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "member_id", nullable = false, updatable = false)
    private UUID memberId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 16)
    private PaymentMethod method;

    @Column(updatable = false, length = 100)
    private String reference;

    @Column(nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "paid_at", nullable = false, updatable = false)
    private Instant paidAt;

    @Column(name = "created_by", updatable = false)
    private UUID createdBy;

    /** Loaded for a whole page of payments at once in lists. */
    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "payment_id", nullable = false, updatable = false)
    @BatchSize(size = 100)
    private List<PaymentAllocation> allocations = new ArrayList<>();

    /** Ids are assigned here, so Spring Data can't tell a new payment by a null id. */
    @Transient
    private boolean isNew;

    protected Payment() {
    }

    /** A new payment of the current tenant; add its allocations with {@link #allocate}. */
    public Payment(UUID id, String number, UUID branchId, UUID memberId, PaymentMethod method,
            String reference, Money amount, UUID createdBy, Instant paidAt) {
        this.id = Objects.requireNonNull(id, "id");
        this.number = Objects.requireNonNull(number, "number");
        this.branchId = Objects.requireNonNull(branchId, "branchId");
        this.memberId = Objects.requireNonNull(memberId, "memberId");
        this.method = Objects.requireNonNull(method, "method");
        this.reference = reference;
        this.amount = Objects.requireNonNull(amount, "amount").amount();
        this.createdBy = createdBy;
        this.paidAt = Objects.requireNonNull(paidAt, "paidAt");
        this.isNew = true;
    }

    /** Puts {@code amount} of this payment towards {@code invoiceId}. */
    public void allocate(UUID invoiceId, Money amount) {
        allocations.add(new PaymentAllocation(UUID.randomUUID(), invoiceId, amount));
    }

    /** The sum of the allocations; equals {@link #getAmount()} for a complete payment. */
    public Money allocatedTotal() {
        return allocations.stream().map(PaymentAllocation::getAmount)
                .reduce(Money.ZERO, Money::add);
    }

    @PostLoad
    @PostPersist
    void markNotNew() {
        isNew = false;
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    @Override
    public UUID getId() {
        return id;
    }

    public String getNumber() {
        return number;
    }

    public UUID getBranchId() {
        return branchId;
    }

    public UUID getMemberId() {
        return memberId;
    }

    public PaymentMethod getMethod() {
        return method;
    }

    public String getReference() {
        return reference;
    }

    public Money getAmount() {
        return Money.of(amount);
    }

    public Instant getPaidAt() {
        return paidAt;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    /** In the order they were added. */
    public List<PaymentAllocation> getAllocations() {
        return Collections.unmodifiableList(allocations);
    }
}
