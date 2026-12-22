package com.fitora.member.web.dto;

/** Regular expressions shared by the request records. */
final class Patterns {

    /**
     * E.164: a plus sign, then 8 to 15 digits with no leading zero. Empty passes, so a missing
     * phone is reported once, as {@code REQUIRED} by {@code @NotBlank}.
     */
    static final String E164 = "^$|^\\+[1-9]\\d{7,14}$";

    /**
     * name@domain.tld; stricter than {@code @Email} alone, which accepts {@code a@b}. Empty is
     * allowed (requests trim first) and stored as no email.
     */
    static final String EMAIL = "^$|^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$";

    private Patterns() {
    }
}
