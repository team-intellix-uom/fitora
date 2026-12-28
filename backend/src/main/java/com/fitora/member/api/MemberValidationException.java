package com.fitora.member.api;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.common.api.ApiException;

/**
 * A {@code 400} with field errors found outside Bean Validation, e.g. {@code BRANCH_NOT_IN_TENANT}
 * on {@code homeBranchId} or an unknown {@code sort} field. The field problems are also in
 * {@code getExtensions()} as {@code fieldErrors}, so the shared handler renders them.
 */
public class MemberValidationException extends ApiException {

    public record FieldProblem(String field, String code) {
    }

    private final List<FieldProblem> fieldProblems;

    public MemberValidationException(String code, String detail, List<FieldProblem> fieldProblems) {
        super(HttpStatus.BAD_REQUEST, code,
                "VALIDATION_FAILED".equals(code) ? "Validation failed" : "Invalid request", detail,
                Map.of(MemberFieldErrors.PROPERTY, MemberFieldErrors.of(fieldProblems)));
        this.fieldProblems = List.copyOf(fieldProblems);
    }

    public List<FieldProblem> getFieldProblems() {
        return fieldProblems;
    }
}
