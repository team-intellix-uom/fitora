package com.fitora.auth.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code fitora.auth.*} (application.yml).
 *
 * @param jwtSecret signs the access tokens; env var {@code JWT_SECRET}
 * @param frontendUrl the origin allowed by CORS; env var {@code FRONTEND_URL}
 */
@ConfigurationProperties("fitora.auth")
public record AuthProperties(String jwtSecret, String frontendUrl, Duration accessTokenTtl,
        Duration refreshTokenTtl, boolean refreshCookieSecure) {
}
