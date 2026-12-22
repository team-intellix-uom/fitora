package com.fitora.common.api;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** {@code 422}: valid input that breaks a business rule, e.g. {@code MEMBERSHIP_EXPIRED}. */
public class BusinessRuleException extends ApiException {

    public BusinessRuleException(String code, String title, String detail) {
        this(code, title, detail, Map.of());
    }

    public BusinessRuleException(String code, String title, String detail,
            Map<String, Object> extensions) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, code, title, detail, extensions);
    }
}
