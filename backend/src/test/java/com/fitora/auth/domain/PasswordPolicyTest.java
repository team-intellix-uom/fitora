package com.fitora.auth.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/** The same cases as the frontend's passwordPolicy.test.ts. */
class PasswordPolicyTest {

    private static List<String> broken(String password) {
        return PasswordPolicy.check(password, "kasun1@gym.lk").stream()
                .map(PasswordPolicy.Violation::code).toList();
    }

    @Test
    void reportsEveryBrokenRule() {
        assertThat(broken("gymrat2026")).isEmpty();
        assertThat(broken("short1")).containsExactly("TOO_SHORT");
        assertThat(broken("12345678")).containsExactly("NEEDS_LETTER");
        assertThat(broken("abcdefgh")).containsExactly("NEEDS_NUMBER");
        assertThat(broken("")).containsExactly("TOO_SHORT", "NEEDS_LETTER", "NEEDS_NUMBER");
        assertThat(broken(" Kasun1@Gym.lk ")).containsExactly("EQUALS_EMAIL");
        assertThat(broken("a1".repeat(37))).containsExactly("TOO_LONG");
    }
}
