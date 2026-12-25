package com.fitora.auth.web;

/** @param expiresIn lifetime of the access token in seconds */
public record TokenResponse(String accessToken, long expiresIn, AuthUserResponse user) {
}
