package com.fitora.auth.domain;

import java.util.Locale;

/** Emails are stored and compared trimmed and in lower case. */
public final class Emails {

    private Emails() {
    }

    public static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
