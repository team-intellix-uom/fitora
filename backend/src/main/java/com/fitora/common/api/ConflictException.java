package com.fitora.common.api;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** {@code 409}: clashes with the current state, e.g. a duplicate or an outdated version. */
public class ConflictException extends ApiException {

    /** {@code 409 CONFLICT}. */
    public ConflictException(String detail) {
        this("CONFLICT", "Conflict", detail);
    }

    public ConflictException(String code, String title, String detail) {
        this(code, title, detail, Map.of());
    }

    public ConflictException(String code, String title, String detail,
            Map<String, Object> extensions) {
        super(HttpStatus.CONFLICT, code, title, detail, extensions);
    }
}
