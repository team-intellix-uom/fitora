package com.fitora.auth.domain;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** The password rules of docs/api/auth.md#password-policy; the frontend checks the same ones. */
public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    /** BCrypt can't use more. */
    public static final int MAX_BYTES = 72;

    /** One broken rule. */
    public record Violation(String code, String message) {
    }

    private PasswordPolicy() {
    }

    /** The broken rules, in the order the UI lists them; empty when the password is fine. */
    public static List<Violation> check(String password, String email) {
        List<Violation> broken = new ArrayList<>();
        if (password.length() < MIN_LENGTH) {
            broken.add(new Violation("TOO_SHORT", "Password must be at least 8 characters."));
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            broken.add(new Violation("TOO_LONG", "Password is too long."));
        }
        if (password.codePoints().noneMatch(Character::isLetter)) {
            broken.add(new Violation("NEEDS_LETTER", "Password must contain a letter."));
        }
        if (password.chars().noneMatch(c -> c >= '0' && c <= '9')) {
            broken.add(new Violation("NEEDS_NUMBER", "Password must contain a number."));
        }
        if (Emails.normalize(password).equals(Emails.normalize(email))) {
            broken.add(new Violation("EQUALS_EMAIL", "Password must not be the email address."));
        }
        return broken;
    }
}
