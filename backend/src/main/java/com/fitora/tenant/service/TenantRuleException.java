package com.fitora.tenant.service;

import java.util.Comparator;
import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;

import jakarta.validation.ConstraintViolation;

/**
 * Any error of the tenant endpoints with its stable {@code code} (docs/api/tenant.md): invalid
 * input (400), a forbidden role (403), a missing gym or branch (404), a uniqueness clash (409, with
 * a {@code fieldErrors} entry for the field) or a broken rule (422). {@code TenantProblemAdvice}
 * renders it as a ProblemDetail.
 *
 * <p>TODO(F6): extend {@code BusinessRuleException} from common once it is merged; keep the codes.
 */
public class TenantRuleException extends RuntimeException {

    /** One {@code fieldErrors} entry: the request property path and its code. */
    public record FieldProblem(String field, String code) {
    }

    private final HttpStatus status;
    private final String code;
    private final String title;
    private final List<FieldProblem> fieldProblems;

    public TenantRuleException(HttpStatus status, String code, String title, String detail,
            List<FieldProblem> fieldProblems) {
        super(detail);
        this.status = status;
        this.code = code;
        this.title = title;
        this.fieldProblems = List.copyOf(fieldProblems);
    }

    /** {@code 400 VALIDATION_FAILED} with these field problems. */
    public static TenantRuleException validation(List<FieldProblem> fieldProblems) {
        return validation("Some fields are invalid.", fieldProblems);
    }

    /** {@code 400 VALIDATION_FAILED} with this detail and field problems. */
    public static TenantRuleException validation(String detail, List<FieldProblem> fieldProblems) {
        return new TenantRuleException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                "Validation failed", detail, fieldProblems);
    }

    /** {@code 400 VALIDATION_FAILED} from Bean Validation; each message is a field code. */
    public static TenantRuleException validation(Set<? extends ConstraintViolation<?>> violations) {
        return validation(violations.stream()
                .map(v -> new FieldProblem(v.getPropertyPath().toString(), v.getMessage()))
                .sorted(Comparator.comparing(FieldProblem::field)
                        .thenComparing(FieldProblem::code))
                .toList());
    }

    public static TenantRuleException forbidden() {
        return new TenantRuleException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                "Your role has no access to this.", List.of());
    }

    public static TenantRuleException tenantNotFound() {
        return new TenantRuleException(HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND", "Gym not found",
                "No such gym.", List.of());
    }

    /** Also for a branch of another tenant. */
    public static TenantRuleException branchNotFound() {
        return new TenantRuleException(HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND",
                "Branch not found", "No such branch in this gym.", List.of());
    }

    /** {@code 409} with a {@code fieldErrors} entry naming the clashing field. */
    public static TenantRuleException conflict(String code, String title, String detail,
            String field) {
        return new TenantRuleException(HttpStatus.CONFLICT, code, title, detail,
                List.of(new FieldProblem(field, code)));
    }

    /** {@code 422}: a broken business rule. */
    public static TenantRuleException rule(String code, String title, String detail) {
        return new TenantRuleException(HttpStatus.UNPROCESSABLE_ENTITY, code, title, detail,
                List.of());
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public String getTitle() {
        return title;
    }

    public List<FieldProblem> getFieldProblems() {
        return fieldProblems;
    }
}
