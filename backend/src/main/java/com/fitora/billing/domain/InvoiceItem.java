package com.fitora.billing.domain;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.UUID;

import com.fitora.billing.api.DiscountType;
import com.fitora.billing.api.LineAmounts;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.common.api.Money;
import com.fitora.common.domain.TenantScopedEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** One line of an {@link Invoice}, saved with it. Never changes once issued. */
@Entity
@Table(name = "billing_invoice_item")
public class InvoiceItem extends TenantScopedEntity {

    @Id
    private UUID id;

    @Column(name = "line_no", nullable = false, updatable = false)
    private short lineNo;

    @Column(nullable = false, updatable = false, length = 200)
    private String description;

    @Column(nullable = false, updatable = false)
    private int quantity;

    @Column(name = "unit_price", nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice;

    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", nullable = false, updatable = false, length = 8)
    private DiscountType discountType;

    @Column(name = "discount_value", nullable = false, updatable = false, precision = 12,
            scale = 2)
    private BigDecimal discountValue;

    @Column(name = "discount_amount", nullable = false, updatable = false, precision = 12,
            scale = 2)
    private BigDecimal discountAmount;

    @Column(name = "tax_rate", nullable = false, updatable = false, precision = 5, scale = 2)
    private BigDecimal taxRate;

    @Column(name = "line_subtotal", nullable = false, updatable = false, precision = 12,
            scale = 2)
    private BigDecimal lineSubtotal;

    @Column(name = "line_tax", nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal lineTax;

    @Column(name = "line_total", nullable = false, updatable = false, precision = 12, scale = 2)
    private BigDecimal lineTotal;

    protected InvoiceItem() {
    }

    InvoiceItem(UUID id, int lineNo, NewInvoiceLine line, LineAmounts amounts) {
        this.id = Objects.requireNonNull(id, "id");
        this.lineNo = (short) lineNo;
        this.description = Objects.requireNonNull(line.description(), "description");
        this.quantity = line.quantity();
        this.unitPrice = line.unitPrice().amount();
        this.discountType = line.discountType();
        // Scale 2, as the columns store them, so a new item reads the same as a loaded one.
        this.discountValue = line.discountValue().setScale(Money.SCALE, Money.ROUNDING);
        this.discountAmount = amounts.discountAmount().amount();
        this.taxRate = line.taxRate().setScale(Money.SCALE, Money.ROUNDING);
        this.lineSubtotal = amounts.lineSubtotal().amount();
        this.lineTax = amounts.lineTax().amount();
        this.lineTotal = amounts.lineTotal().amount();
    }

    public UUID getId() {
        return id;
    }

    public int getLineNo() {
        return lineNo;
    }

    public String getDescription() {
        return description;
    }

    public int getQuantity() {
        return quantity;
    }

    public Money getUnitPrice() {
        return Money.of(unitPrice);
    }

    public DiscountType getDiscountType() {
        return discountType;
    }

    /** An LKR amount or a percentage, see {@link #getDiscountType()}. */
    public BigDecimal getDiscountValue() {
        return discountValue;
    }

    public Money getDiscountAmount() {
        return Money.of(discountAmount);
    }

    /** Percent. */
    public BigDecimal getTaxRate() {
        return taxRate;
    }

    public Money getLineSubtotal() {
        return Money.of(lineSubtotal);
    }

    public Money getLineTax() {
        return Money.of(lineTax);
    }

    public Money getLineTotal() {
        return Money.of(lineTotal);
    }
}
