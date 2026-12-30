package com.fitora.billing.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.data.domain.Persistable;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.api.InvoiceTotals;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.billing.api.PricingCalculator;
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
import jakarta.persistence.OrderBy;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

/**
 * An invoice and its lines. The amounts are worked out by {@link PricingCalculator} when it is
 * created and never change; payments only raise {@code amountPaid}, which also sets the status
 * (docs/api/billing.md#invoice-maths).
 *
 * <p>The member and branch are ids only: names come from {@code MemberApi} and {@code BranchApi}
 * when the invoice is shown.
 */
@Entity
@Table(name = "billing_invoice")
public class Invoice extends TenantScopedEntity implements Persistable<UUID> {

    @Id
    private UUID id;

    @Column(nullable = false, updatable = false, length = 20)
    private String number;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "member_id", nullable = false, updatable = false)
    private UUID memberId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 12)
    private InvoiceSource source;

    @Column(name = "source_id", updatable = false)
    private UUID sourceId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private InvoiceStatus status;

    @Column(name = "issue_date", nullable = false, updatable = false)
    private LocalDate issueDate;

    @Column(name = "due_date", nullable = false, updatable = false)
    private LocalDate dueDate;

    @Column(nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal subtotal;

    @Column(name = "discount_total", nullable = false, updatable = false, precision = 12,
            scale = 2)
    private BigDecimal discountTotal;

    @Column(name = "tax_total", nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal taxTotal;

    @Column(nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal total;

    @Column(name = "amount_paid", nullable = false, precision = 12, scale = 2)
    private BigDecimal amountPaid;

    @Column(updatable = false, length = 500)
    private String notes;

    @Column(name = "created_by", updatable = false)
    private UUID createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true)
    @JoinColumn(name = "invoice_id", nullable = false, updatable = false)
    @OrderBy("lineNo")
    private List<InvoiceItem> items = new ArrayList<>();

    /** Ids are assigned here, so Spring Data can't tell a new invoice by a null id. */
    @Transient
    private boolean isNew;

    protected Invoice() {
    }

    /**
     * A new invoice of the current tenant, nothing paid yet. A 0.00 invoice (everything
     * discounted) is {@code PAID} straight away.
     *
     * @param lines 1 or more lines, in order; their ranges must already be validated
     * @throws IllegalArgumentException for no lines or a line outside the ranges
     */
    public Invoice(UUID id, String number, UUID branchId, UUID memberId, InvoiceSource source,
            UUID sourceId, LocalDate issueDate, LocalDate dueDate, String notes,
            List<NewInvoiceLine> lines, UUID createdBy, Instant now) {
        this.id = Objects.requireNonNull(id, "id");
        this.number = Objects.requireNonNull(number, "number");
        this.branchId = Objects.requireNonNull(branchId, "branchId");
        this.memberId = Objects.requireNonNull(memberId, "memberId");
        this.source = Objects.requireNonNull(source, "source");
        this.sourceId = sourceId;
        this.issueDate = Objects.requireNonNull(issueDate, "issueDate");
        this.dueDate = Objects.requireNonNull(dueDate, "dueDate");
        this.notes = notes;
        this.createdBy = createdBy;
        this.createdAt = Objects.requireNonNull(now, "now");
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("an invoice needs at least one line");
        }

        InvoiceTotals totals = PricingCalculator.totals(
                lines.stream().map(NewInvoiceLine::priceLine).toList());
        for (int i = 0; i < lines.size(); i++) {
            items.add(new InvoiceItem(UUID.randomUUID(), i + 1, lines.get(i),
                    totals.lines().get(i)));
        }
        this.subtotal = totals.subtotal().amount();
        this.discountTotal = totals.discountTotal().amount();
        this.taxTotal = totals.taxTotal().amount();
        this.total = totals.total().amount();
        this.amountPaid = Money.ZERO.amount();
        this.status = statusFor(Money.ZERO, totals.total());
        this.isNew = true;
    }

    /**
     * Adds a payment of {@code amount} and updates the status. Call it with the invoice locked
     * ({@code InvoiceRepository.findForUpdate}); the service checks the rules first and answers
     * with their error codes.
     *
     * @throws IllegalStateException when the amount is not positive or above {@link #balanceDue()}
     */
    public void applyPayment(Money amount) {
        Objects.requireNonNull(amount, "amount");
        if (amount.isNegative() || amount.isZero()) {
            throw new IllegalStateException("A payment must be positive: " + amount);
        }
        if (amount.compareTo(balanceDue()) > 0) {
            throw new IllegalStateException("Payment " + amount + " exceeds the balance "
                    + balanceDue() + " of invoice " + number);
        }
        Money paid = getAmountPaid().add(amount);
        this.amountPaid = paid.amount();
        this.status = statusFor(paid, getTotal());
    }

    /** {@code total - amountPaid}. */
    public Money balanceDue() {
        return getTotal().subtract(getAmountPaid());
    }

    /** Something is still owed and the due date is before {@code today} (business date). */
    public boolean isOverdue(LocalDate today) {
        return !balanceDue().isZero() && dueDate.isBefore(today);
    }

    private static InvoiceStatus statusFor(Money paid, Money total) {
        if (paid.compareTo(total) == 0) {
            return InvoiceStatus.PAID;
        }
        return paid.isZero() ? InvoiceStatus.ISSUED : InvoiceStatus.PARTIALLY_PAID;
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

    public InvoiceSource getSource() {
        return source;
    }

    public UUID getSourceId() {
        return sourceId;
    }

    public InvoiceStatus getStatus() {
        return status;
    }

    public LocalDate getIssueDate() {
        return issueDate;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public Money getSubtotal() {
        return Money.of(subtotal);
    }

    public Money getDiscountTotal() {
        return Money.of(discountTotal);
    }

    public Money getTaxTotal() {
        return Money.of(taxTotal);
    }

    public Money getTotal() {
        return Money.of(total);
    }

    public Money getAmountPaid() {
        return Money.of(amountPaid);
    }

    public String getNotes() {
        return notes;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    /** In line order. */
    public List<InvoiceItem> getItems() {
        return Collections.unmodifiableList(items);
    }
}
