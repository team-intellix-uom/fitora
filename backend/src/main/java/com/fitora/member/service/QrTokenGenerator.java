package com.fitora.member.service;

import java.security.SecureRandom;
import java.util.Base64;

import org.springframework.stereotype.Component;

/** Random, URL-safe QR tokens (256 bits). Not derived from the member id. */
@Component
class QrTokenGenerator {

    private static final int TOKEN_BYTES = 32;

    private final SecureRandom random = new SecureRandom();

    String newToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
