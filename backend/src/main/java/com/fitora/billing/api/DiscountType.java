package com.fitora.billing.api;

/** How an invoice line's {@code discountValue} is read (docs/api/billing.md#invoice-maths). */
public enum DiscountType {
    /** A fixed LKR amount, at most the line subtotal. */
    AMOUNT,
    /** A percentage of the line subtotal, 0 to 100. */
    PERCENT
}
