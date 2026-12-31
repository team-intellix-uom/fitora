package com.fitora.tenant.api;

/**
 * ISO 4217 code of the money a gym works in (SRS FR-TEN-02). A fixed list for CORE; a gym
 * registered without one uses {@link #LKR}.
 */
public enum CurrencyCode {
    LKR,
    USD,
    EUR,
    GBP,
    INR;

    /** The currency of a gym registered without one. */
    public static final CurrencyCode DEFAULT = LKR;
}
