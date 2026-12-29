package com.fitora.billing.api;

import com.fitora.common.api.Money;

/** One line's resolved amounts: {@code lineTotal = lineSubtotal - discountAmount + lineTax}. */
public record LineAmounts(Money lineSubtotal, Money discountAmount, Money lineTax,
        Money lineTotal) {
}
