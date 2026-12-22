package com.fitora.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;

class MoneyTest {

    @Test
    void addsTenAndTwentyCentsExactly() {
        Money sum = Money.of("0.10").add(Money.of("0.20"));
        assertThat(sum).isEqualTo(Money.of("0.30"));
        assertThat(sum.amount()).isEqualByComparingTo("0.30").hasScaleOf(2);
        assertThat(sum.toString()).isEqualTo("0.30");
    }

    @Test
    void subtracts() {
        assertThat(Money.of("100.00").subtract(Money.of("0.01"))).isEqualTo(Money.of("99.99"));
        assertThat(Money.of("1.00").subtract(Money.of("2.50")).isNegative()).isTrue();
    }

    @Test
    void roundsHalfUpToTwoPlaces() {
        assertThat(Money.of("1.005").amount()).isEqualTo(new BigDecimal("1.01"));
        assertThat(Money.of("1.004").amount()).isEqualTo(new BigDecimal("1.00"));
        assertThat(Money.of("-1.005").amount()).isEqualTo(new BigDecimal("-1.01"));
    }

    @Test
    void percentOfRoundsHalfUp() {
        // 10% of 333.35 = 33.335
        assertThat(Money.of("333.35").percentOf(BigDecimal.TEN)).isEqualTo(Money.of("33.34"));
        assertThat(Money.of("1500.00").percentOf(new BigDecimal("12.5")))
                .isEqualTo(Money.of("187.50"));
        assertThat(Money.of("99.99").percentOf(BigDecimal.ZERO)).isEqualTo(Money.ZERO);
        assertThat(Money.of("200.00").percentOf(new BigDecimal("100")))
                .isEqualTo(Money.of("200.00"));
    }

    @Test
    void normalisesTheScaleSoEqualAmountsAreEqual() {
        assertThat(Money.ofLong(5).amount()).isEqualTo(new BigDecimal("5.00"));
        assertThat(Money.ofLong(5)).isEqualTo(Money.of("5.00")).isEqualTo(Money.of("5"))
                .hasSameHashCodeAs(Money.of(new BigDecimal("5.000")));
        assertThat(Money.ZERO.isZero()).isTrue();
        assertThat(Money.of("-0.00").isZero()).isTrue();
    }

    @Test
    void comparesByAmount() {
        assertThat(Money.of("10.00")).isGreaterThan(Money.of("9.99"));
        assertThat(Money.of("10")).isEqualByComparingTo(Money.of("10.00"));
    }

    @Test
    void rejectsNull() {
        assertThatThrownBy(() -> Money.of((BigDecimal) null))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> Money.of((String) null))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> Money.of("1.00").percentOf(null))
                .isInstanceOf(NullPointerException.class);
    }

    @Test
    void isAPlainNumberInJson() throws Exception {
        ObjectMapper json = new ObjectMapper();
        assertThat(json.writeValueAsString(Money.of("1500.5"))).isEqualTo("1500.50");
        assertThat(json.readValue("1500.505", Money.class)).isEqualTo(Money.of("1500.51"));
    }
}
