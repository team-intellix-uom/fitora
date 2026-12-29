package com.fitora.billing.api;

import java.math.BigDecimal;

import com.fitora.common.api.Money;

/**
 * One line of a {@link NewInvoice}. A line without a discount has {@link DiscountType#AMOUNT} and
 * {@code discountValue} 0.
 *
 * @param description at most 200 characters
 * @param quantity at least 1
 * @param unitPrice more than 0
 * @param discountValue see {@link PriceLine}
 * @param taxRate percent, 0 to 100
 */
public record NewInvoiceLine(String description, int quantity, Money unitPrice,
        DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate) {

    /** The part {@link PricingCalculator} prices. */
    public PriceLine priceLine() {
        return new PriceLine(quantity, unitPrice, discountType, discountValue, taxRate);
    }
}
