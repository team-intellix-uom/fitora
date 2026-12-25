package com.fitora.auth.web;

import jakarta.validation.constraints.NotBlank;

/** @param tenantSlug the gym ID; left out by platform admins */
public record LoginRequest(String tenantSlug, @NotBlank String email, @NotBlank String password) {

    /** Keeps the password out of logs. */
    @Override
    public String toString() {
        return "LoginRequest[tenantSlug=" + tenantSlug + "]";
    }
}
