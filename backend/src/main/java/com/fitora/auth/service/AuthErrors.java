package com.fitora.auth.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.auth.domain.PasswordPolicy;
import com.fitora.common.api.ApiException;

/** The errors of docs/api/auth.md#error-code-index. */
final class AuthErrors {

    private AuthErrors() {
    }

    /** The same for an unknown gym, an unknown email and a wrong password. */
    static ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                "Invalid credentials", "The email or password is incorrect.");
    }

    static ApiException accountLocked(Instant until) {
        return new ApiException(HttpStatus.LOCKED, "ACCOUNT_LOCKED", "Account locked",
                "Too many failed sign-in attempts.", Map.of("lockedUntil", until));
    }

    static ApiException accountDisabled() {
        return new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED", "Account disabled",
                "This account has been deactivated.");
    }

    static ApiException tenantNotOperational() {
        return new ApiException(HttpStatus.FORBIDDEN, "TENANT_NOT_OPERATIONAL",
                "Gym not operational", "This gym's account isn't active.");
    }

    static ApiException refreshInvalid() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "REFRESH_INVALID", "Session expired",
                "Sign in again.");
    }

    static ApiException branchNotInTenant() {
        return new ApiException(HttpStatus.BAD_REQUEST, "BRANCH_NOT_IN_TENANT", "Unknown branch",
                "A branch does not belong to this gym.", Map.of("fieldErrors",
                        List.of(fieldError("branchIds", "BRANCH_NOT_IN_TENANT",
                                "This branch does not belong to this gym."))));
    }

    static ApiException passwordPolicy(List<PasswordPolicy.Violation> broken) {
        return new ApiException(HttpStatus.BAD_REQUEST, "PASSWORD_POLICY", "Password too weak",
                "The password does not meet the policy.", Map.of("fieldErrors", broken.stream()
                        .map(v -> fieldError("newPassword", v.code(), v.message())).toList()));
    }

    private static Map<String, String> fieldError(String field, String code, String message) {
        return Map.of("field", field, "code", code, "message", message);
    }
}
