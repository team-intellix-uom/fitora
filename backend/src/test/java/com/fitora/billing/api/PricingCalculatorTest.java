package com.fitora.billing.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.fitora.common.api.Money;

/** The same cases as the frontend's {@code features/billing/lib/money.test.ts}, plus ranges. */
class PricingCalculatorTest {

    private static PriceLine line(int quantity, String unitPrice, DiscountType type,
            String discountValue, String taxRate) {
        return new PriceLine(quantity, Money.of(unitPrice), type, new BigDecimal(discountValue),
                new BigDecimal(taxRate));
    }

    private static PriceLine plain(String unitPrice, String taxRate) {
        return line(1, unitPrice, DiscountType.AMOUNT, "0", taxRate);
    }

    private static LineAmounts amounts(String subtotal, String discount, String tax,
            String total) {
        return new LineAmounts(Money.of(subtotal), Money.of(discount), Money.of(tax),
                Money.of(total));
    }

    @Test
    void appliesAnAmountDiscountThenTaxOnTheDiscountedAmount() {
        assertThat(PricingCalculator.line(line(1, "2500", DiscountType.AMOUNT, "250", "15")))
                .isEqualTo(amounts("2500", "250", "337.50", "2587.50"));
    }

    @Test
    void appliesPercentDiscountToTheLineSubtotalAsInTheDocExample() {
        assertThat(PricingCalculator.line(line(1, "2500", DiscountType.PERCENT, "10", "15")))
                .isEqualTo(amounts("2500", "250", "337.50", "2587.50"));
    }

    @Test
    void roundsPercentDiscountHalfUp() {
        // 3 × 33.33 = 99.99; 7.5% = 7.49925 -> 7.50
        assertThat(PricingCalculator.line(line(3, "33.33", DiscountType.PERCENT, "7.5", "0"))
                .discountAmount()).isEqualTo(Money.of("7.50"));
        // 0.10 × 5% = 0.005 -> 0.01
        assertThat(PricingCalculator.line(line(1, "0.10", DiscountType.PERCENT, "5", "0"))
                .discountAmount()).isEqualTo(Money.of("0.01"));
    }

    @Test
    void roundsTaxHalfUpPerLine() {
        // 0.10 × 15% = 0.015 -> 0.02
        assertThat(PricingCalculator.line(plain("0.10", "15")).lineTax())
                .isEqualTo(Money.of("0.02"));
    }

    @Test
    void sumsTheRoundedLineAmountsIntoTheInvoiceTotals() {
        InvoiceTotals totals = PricingCalculator.totals(List.of(
                line(1, "2500", DiscountType.PERCENT, "10", "15"),
                line(2, "300", DiscountType.AMOUNT, "0", "0"),
                plain("0.10", "15"),
                plain("0.10", "15")));

        assertThat(totals.lines()).hasSize(4);
        assertThat(totals.lines().get(1)).isEqualTo(amounts("600", "0", "0", "600"));
        assertThat(totals.subtotal()).isEqualTo(Money.of("3100.20"));
        assertThat(totals.discountTotal()).isEqualTo(Money.of("250.00"));
        // 337.50 + 0.02 + 0.02, not round(0.03)
        assertThat(totals.taxTotal()).isEqualTo(Money.of("337.54"));
        assertThat(totals.total()).isEqualTo(Money.of("3187.74"));
    }

    @Test
    void allowsTheEdgesOfEachRange() {
        assertThat(PricingCalculator.line(line(2, "300", DiscountType.AMOUNT, "600", "100")))
                .isEqualTo(amounts("600", "600", "0", "0"));
        assertThat(PricingCalculator.line(line(1, "300", DiscountType.PERCENT, "100", "0")))
                .isEqualTo(amounts("300", "300", "0", "0"));
        assertThat(PricingCalculator.line(line(1, "300", DiscountType.AMOUNT, "0", "100")))
                .isEqualTo(amounts("300", "0", "300", "600"));
    }

    @Test
    void totalsOfNoLinesAreZero() {
        InvoiceTotals totals = PricingCalculator.totals(List.of());
        assertThat(totals.total()).isEqualTo(Money.ZERO);
        assertThat(totals.lines()).isEmpty();
    }

    @Test
    void rejectsInputOutsideTheRanges() {
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(0, "100", DiscountType.AMOUNT, "0", "0"))).withMessageContaining("quantity");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "-1", DiscountType.AMOUNT, "0", "0"))).withMessageContaining("unitPrice");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(2, "300", DiscountType.AMOUNT, "600.01", "0")))
                .withMessageContaining("AMOUNT");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "300", DiscountType.AMOUNT, "-1", "0"))).withMessageContaining("AMOUNT");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "300", DiscountType.PERCENT, "100.01", "0")))
                .withMessageContaining("PERCENT");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "300", DiscountType.PERCENT, "-0.01", "0")))
                .withMessageContaining("PERCENT");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "300", DiscountType.AMOUNT, "0", "100.01")))
                .withMessageContaining("taxRate");
        assertThatIllegalArgumentException().isThrownBy(() -> PricingCalculator.line(
                line(1, "300", DiscountType.AMOUNT, "0", "-1"))).withMessageContaining("taxRate");
    }
}
