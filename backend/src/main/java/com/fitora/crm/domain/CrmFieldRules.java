package com.fitora.crm.domain;

import java.util.Locale;

/**
 * Field rules and {@code fieldErrors} codes of docs/api/crm.md, shared by the request records and
 * the services. The frontend's {@code features/crm/schemas.ts} uses the same rules.
 */
public final class CrmFieldRules {

    /** E.164, e.g. {@code +94771234567}. */
    public static final String PHONE_PATTERN = "^\\+[1-9]\\d{7,14}$";

    public static final int NAME_MAX = 60;
    public static final int EMAIL_MAX = 254;
    public static final int SOURCE_DETAIL_MAX = 120;
    public static final int INTEREST_MAX = 200;
    public static final int NOTES_MAX = 1000;
    public static final int LOST_REASON_MAX = 500;
    /** A follow-up may be scheduled at most this many days ahead. */
    public static final int MAX_SCHEDULE_DAYS = 366;

    // fieldErrors codes
    public static final String REQUIRED = "REQUIRED";
    public static final String TOO_LONG = "TOO_LONG";
    public static final String INVALID_FORMAT = "INVALID_FORMAT";
    public static final String INVALID_PHONE = "INVALID_PHONE";
    public static final String INVALID_EMAIL = "INVALID_EMAIL";
    public static final String INVALID_SORT = "INVALID_SORT";
    public static final String OUT_OF_RANGE = "OUT_OF_RANGE";
    public static final String IN_FUTURE = "IN_FUTURE";
    public static final String BRANCH_NOT_IN_TENANT = "BRANCH_NOT_IN_TENANT";

    private CrmFieldRules() {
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
}
