package com.fitora.billing.api;

import java.util.List;

import com.fitora.common.api.Money;

/** Each line's amounts, in input order, and their sums. */
public record InvoiceTotals(List<LineAmounts> lines, Money subtotal, Money discountTotal,
        Money taxTotal, Money total) {

    public InvoiceTotals {
        lines = List.copyOf(lines);
    }
}
