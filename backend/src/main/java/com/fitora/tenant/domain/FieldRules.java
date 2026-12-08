package com.fitora.tenant.domain;

import java.util.Locale;

/**
 * Field rules and {@code fieldErrors} codes of docs/api/tenant.md, shared by the request records
 * and the services. The frontend's {@code features/tenant/schemas.ts} uses the same rules.
 */
public final class FieldRules {

    /** Lower-case letters, digits and single hyphens. 3–40 characters (checked separately). */
    public static final String SLUG_PATTERN = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
    /** 2–10 of A–Z, 0–9 and hyphen. Input is upper-cased first. */
    public static final String BRANCH_CODE_PATTERN = "^[A-Z0-9-]{2,10}$";
    /** E.164, e.g. {@code +94771234567}. */
    public static final String PHONE_PATTERN = "^\\+[1-9]\\d{7,14}$";

    public static final int NAME_MIN = 2;
    public static final int NAME_MAX = 80;
    public static final int SLUG_MIN = 3;
    public static final int SLUG_MAX = 40;
    public static final int ADDRESS_MIN = 5;
    public static final int ADDRESS_MAX = 200;
    public static final int EMAIL_MAX = 254;
    public static final int REASON_MAX = 500;

    public static final int TRIAL_DAYS = 14;
    public static final String MAIN_BRANCH_NAME = "Main";
    public static final String MAIN_BRANCH_CODE = "MAIN";

    // fieldErrors codes
    public static final String REQUIRED = "REQUIRED";
    public static final String TOO_SHORT = "TOO_SHORT";
    public static final String TOO_LONG = "TOO_LONG";
    public static final String INVALID_FORMAT = "INVALID_FORMAT";
    public static final String INVALID_SLUG = "INVALID_SLUG";
    public static final String INVALID_BRANCH_CODE = "INVALID_BRANCH_CODE";
    public static final String INVALID_PHONE = "INVALID_PHONE";
    public static final String INVALID_EMAIL = "INVALID_EMAIL";
    public static final String INVALID_TIMEZONE = "INVALID_TIMEZONE";
    public static final String INVALID_SORT = "INVALID_SORT";
    public static final String OUT_OF_RANGE = "OUT_OF_RANGE";

    private FieldRules() {
    }

    /** Trimmed, or {@code null} when null or blank. */
    public static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /** Trimmed and lower-cased, or {@code null} when null or blank. */
    public static String lowerTrimToNull(String value) {
        String trimmed = trimToNull(value);
        return trimmed == null ? null : trimmed.toLowerCase(Locale.ROOT);
    }

    /** Trimmed and upper-cased, or {@code null} when null or blank. */
    public static String upperTrimToNull(String value) {
        String trimmed = trimToNull(value);
        return trimmed == null ? null : trimmed.toUpperCase(Locale.ROOT);
    }
}
