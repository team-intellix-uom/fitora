package com.fitora.crm.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import com.fitora.crm.service.CrmRuleException.FieldProblem;

import jakarta.validation.ConstraintViolation;

/** Collects {@code fieldErrors} of one request, then throws them all at once. */
final class FieldProblems {

    private final List<FieldProblem> problems = new ArrayList<>();

    FieldProblems add(String field, String code) {
        problems.add(new FieldProblem(field, code));
        return this;
    }

    /** Bean Validation results, their paths prefixed with {@code prefix} (e.g. {@code next.}). */
    FieldProblems addAll(String prefix, Set<? extends ConstraintViolation<?>> violations) {
        violations.forEach(v -> add(prefix + v.getPropertyPath(), v.getMessage()));
        return this;
    }

    boolean isEmpty() {
        return problems.isEmpty();
    }

    /** @throws CrmRuleException {@code 400 VALIDATION_FAILED} when any problem was added */
    void throwIfAny() {
        if (!problems.isEmpty()) {
            throw CrmRuleException.validation(problems);
        }
    }
}
