package com.fitora.billing.api;

import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;

import com.fitora.common.api.Money;

/**
 * Invoice maths of docs/api/billing.md#invoice-maths, the same as the frontend's
 * {@code features/billing/lib/money.ts}. Per line, each step rounded to 2 decimals
 * {@code HALF_UP}:
 *
 * <pre>
 * lineSubtotal   = quantity × unitPrice
 * discountAmount = AMOUNT: discountValue; PERCENT: lineSubtotal × discountValue / 100
 * lineTax        = (lineSubtotal − discountAmount) × taxRate / 100
 * lineTotal      = lineSubtotal − discountAmount + lineTax
 * </pre>
 *
 * <p>Invoice totals are the sums of the rounded line amounts. Input outside the ranges (quantity
 * below 1, negative amounts, a discount above the line subtotal or 100%, tax outside 0 to 100)
 * throws {@link IllegalArgumentException}; validate requests before calling.
 */
public final class PricingCalculator {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private PricingCalculator() {
    }

    /** One line's amounts. */
    public static LineAmounts line(PriceLine line) {
        Objects.requireNonNull(line, "line");
        if (line.quantity() < 1) {
            throw new IllegalArgumentException("quantity must be at least 1: " + line.quantity());
        }
        if (line.unitPrice().isNegative()) {
            throw new IllegalArgumentException("unitPrice must not be negative: "
                    + line.unitPrice());
        }
        requirePercent("taxRate", line.taxRate());

        Money subtotal = Money.of(line.unitPrice().amount()
                .multiply(BigDecimal.valueOf(line.quantity())));
        Money discount = switch (line.discountType()) {
            case AMOUNT -> {
                Money amount = Money.of(line.discountValue());
                if (amount.isNegative() || amount.compareTo(subtotal) > 0) {
                    throw new IllegalArgumentException("an AMOUNT discount must be 0 to "
                            + subtotal + ": " + amount);
                }
                yield amount;
            }
            case PERCENT -> {
                requirePercent("a PERCENT discount", line.discountValue());
                yield subtotal.percentOf(line.discountValue());
            }
        };
        // Tax is on the discounted amount.
        Money tax = subtotal.subtract(discount).percentOf(line.taxRate());
        return new LineAmounts(subtotal, discount, tax, subtotal.subtract(discount).add(tax));
    }

    /** Every line's amounts and their sums. */
    public static InvoiceTotals totals(List<PriceLine> lines) {
        Objects.requireNonNull(lines, "lines");
        List<LineAmounts> amounts = lines.stream().map(PricingCalculator::line).toList();
        Money subtotal = Money.ZERO;
        Money discount = Money.ZERO;
        Money tax = Money.ZERO;
        Money total = Money.ZERO;
        for (LineAmounts a : amounts) {
            subtotal = subtotal.add(a.lineSubtotal());
            discount = discount.add(a.discountAmount());
            tax = tax.add(a.lineTax());
            total = total.add(a.lineTotal());
        }
        return new InvoiceTotals(amounts, subtotal, discount, tax, total);
    }

    private static void requirePercent(String name, BigDecimal value) {
        if (value.signum() < 0 || value.compareTo(HUNDRED) > 0) {
            throw new IllegalArgumentException(name + " must be 0 to 100: " + value);
        }
    }
}
