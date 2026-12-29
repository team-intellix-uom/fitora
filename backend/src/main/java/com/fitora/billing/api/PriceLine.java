package com.fitora.billing.api;

import java.math.BigDecimal;
import java.util.Objects;

import com.fitora.common.api.Money;

/**
 * The priced part of an invoice line, the input of {@link PricingCalculator}.
 *
 * @param discountValue an LKR amount ({@link DiscountType#AMOUNT}) or a percentage
 *        ({@link DiscountType#PERCENT}); {@code 0} for no discount
 * @param taxRate percent, e.g. {@code 15}
 */
public record PriceLine(int quantity, Money unitPrice, DiscountType discountType,
        BigDecimal discountValue, BigDecimal taxRate) {

    public PriceLine {
        Objects.requireNonNull(unitPrice, "unitPrice");
        Objects.requireNonNull(discountType, "discountType");
        Objects.requireNonNull(discountValue, "discountValue");
        Objects.requireNonNull(taxRate, "taxRate");
    }
}
