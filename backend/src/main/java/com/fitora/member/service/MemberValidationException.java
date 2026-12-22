package com.fitora.member.service;

import java.util.List;

/**
 * A {@code 400} with field errors found outside Bean Validation, e.g. {@code BRANCH_NOT_IN_TENANT}
 * on {@code homeBranchId} or an unknown {@code sort} field.
 */
public class MemberValidationException extends RuntimeException {

    public record FieldProblem(String field, String code) {
    }

    private final String code;
    private final List<FieldProblem> fieldProblems;

    public MemberValidationException(String code, String detail, List<FieldProblem> fieldProblems) {
        super(detail);
        this.code = code;
        this.fieldProblems = List.copyOf(fieldProblems);
    }

    public String getCode() {
        return code;
    }

    public List<FieldProblem> getFieldProblems() {
        return fieldProblems;
    }
}
