package com.fitora.common.api;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/**
 * An amount in LKR: always scale 2, rounded {@code HALF_UP} (docs: NUMERIC(12,2)). There is no
 * {@code double} factory on purpose; build it from a {@code String}, {@code BigDecimal} or whole
 * rupees. In JSON it is a plain number, e.g. {@code 1500.00}.
 */
public record Money(BigDecimal amount) implements Comparable<Money> {

    public static final int SCALE = 2;
    public static final RoundingMode ROUNDING = RoundingMode.HALF_UP;
    public static final Money ZERO = new Money(BigDecimal.ZERO);

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    public Money {
        Objects.requireNonNull(amount, "amount");
        amount = amount.setScale(SCALE, ROUNDING);
    }

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static Money of(BigDecimal amount) {
        return new Money(amount);
    }

    /** E.g. {@code Money.of("1500.50")}. */
    public static Money of(String amount) {
        return new Money(new BigDecimal(Objects.requireNonNull(amount, "amount")));
    }

    /** Whole rupees, e.g. {@code Money.ofLong(1500)} is 1500.00. */
    public static Money ofLong(long rupees) {
        return new Money(BigDecimal.valueOf(rupees));
    }

    @JsonValue
    @Override
    public BigDecimal amount() {
        return amount;
    }

    public Money add(Money other) {
        return new Money(amount.add(other.amount));
    }

    public Money subtract(Money other) {
        return new Money(amount.subtract(other.amount));
    }

    /** {@code percent}% of this amount, e.g. 10% of 333.35 is 33.34 (HALF_UP). */
    public Money percentOf(BigDecimal percent) {
        Objects.requireNonNull(percent, "percent");
        return new Money(amount.multiply(percent).divide(HUNDRED, SCALE, ROUNDING));
    }

    public boolean isZero() {
        return amount.signum() == 0;
    }

    public boolean isNegative() {
        return amount.signum() < 0;
    }

    @Override
    public int compareTo(Money other) {
        return amount.compareTo(other.amount);
    }

    @Override
    public String toString() {
        return amount.toPlainString();
    }
}
