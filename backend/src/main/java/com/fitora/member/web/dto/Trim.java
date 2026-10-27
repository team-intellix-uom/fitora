package com.fitora.member.web.dto;

/**
 * Leading/trailing whitespace removal for request fields. The request records call it from their
 * compact constructors, so values are trimmed while the body is read, before validation.
 */
final class Trim {

    private Trim() {
    }

    /** {@code value} without leading/trailing whitespace; {@code null} stays {@code null}. */
    static String strip(String value) {
        return value == null ? null : value.strip();
    }
}
