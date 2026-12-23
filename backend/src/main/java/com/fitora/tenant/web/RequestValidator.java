package com.fitora.tenant.web;

import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import com.fitora.tenant.service.TenantRuleException;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

/**
 * Checks a request body after the role check, so a caller without access gets {@code 403}, not
 * the field errors of its body. (A {@code @Valid} parameter would be checked first.)
 */
@Component
class RequestValidator {

    private final Validator validator;

    RequestValidator(Validator validator) {
        this.validator = validator;
    }

    /** @throws TenantRuleException {@code 400 VALIDATION_FAILED} */
    <T> T valid(T body) {
        if (body == null) {
            throw TenantRuleException.validation("The request body is required.", List.of());
        }
        Set<ConstraintViolation<T>> violations = validator.validate(body);
        if (!violations.isEmpty()) {
            throw TenantRuleException.validation(violations);
        }
        return body;
    }
}
