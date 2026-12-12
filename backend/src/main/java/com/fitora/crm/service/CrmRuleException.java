package com.fitora.crm.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;

import jakarta.validation.ConstraintViolation;

/**
 * Any error of the CRM endpoints with its stable {@code code} (docs/api/crm.md): invalid input
 * (400), a forbidden role or branch (403), a missing lead (404), a uniqueness clash (409, with a
 * {@code fieldErrors} entry), a broken rule (422) or a missing module (503).
 * {@code CrmProblemAdvice} renders it; {@code extensions} become extra ProblemDetail members.
 *
 * <p>TODO(F6): extend {@code BusinessRuleException} from common once it is merged; keep the codes.
 */
public class CrmRuleException extends RuntimeException {

    /** One {@code fieldErrors} entry: the request property path and its code. */
    public record FieldProblem(String field, String code) {
    }

    private final HttpStatus status;
    private final String code;
    private final String title;
    private final List<FieldProblem> fieldProblems;
    private final Map<String, Object> extensions;

    public CrmRuleException(HttpStatus status, String code, String title, String detail,
            List<FieldProblem> fieldProblems, Map<String, Object> extensions) {
        super(detail);
        this.status = status;
        this.code = code;
        this.title = title;
        this.fieldProblems = List.copyOf(fieldProblems);
        this.extensions = Map.copyOf(extensions);
    }

    /** {@code 400 VALIDATION_FAILED} with these field problems. */
    public static CrmRuleException validation(List<FieldProblem> fieldProblems) {
        return validation("Some fields are invalid.", fieldProblems);
    }

    public static CrmRuleException validation(String detail, List<FieldProblem> fieldProblems) {
        return new CrmRuleException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                "Validation failed", detail, sorted(fieldProblems), Map.of());
    }

    /** {@code 400 VALIDATION_FAILED} from Bean Validation; each message is a field code. */
    public static CrmRuleException validation(Set<? extends ConstraintViolation<?>> violations) {
        return validation(violations.stream()
                .map(v -> new FieldProblem(v.getPropertyPath().toString(), v.getMessage()))
                .toList());
    }

    public static CrmRuleException branchRequired() {
        return new CrmRuleException(HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED", "Branch required",
                "Select a branch first (X-Branch-Id).", List.of(), Map.of());
    }

    public static CrmRuleException forbidden() {
        return forbidden("Your role has no access to this.");
    }

    public static CrmRuleException forbidden(String detail) {
        return new CrmRuleException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden", detail,
                List.of(), Map.of());
    }

    /** Also for a lead of another tenant. */
    public static CrmRuleException leadNotFound() {
        return new CrmRuleException(HttpStatus.NOT_FOUND, "LEAD_NOT_FOUND", "Lead not found",
                "No such lead in this gym.", List.of(), Map.of());
    }

    public static CrmRuleException followUpNotFound() {
        return new CrmRuleException(HttpStatus.NOT_FOUND, "FOLLOWUP_NOT_FOUND",
                "Follow-up not found", "No such follow-up on this lead.", List.of(), Map.of());
    }

    /** {@code 409 LEAD_PHONE_EXISTS} with the open lead that has the phone. */
    public static CrmRuleException phoneExists(Object existingLeadId) {
        Map<String, Object> extensions = existingLeadId == null
                ? Map.of() : Map.of("existingLeadId", existingLeadId);
        return new CrmRuleException(HttpStatus.CONFLICT, "LEAD_PHONE_EXISTS", "Phone in use",
                "Another open lead already has this phone number.",
                List.of(new FieldProblem("phone", "LEAD_PHONE_EXISTS")), extensions);
    }

    /** {@code 422}: a broken business rule. */
    public static CrmRuleException rule(String code, String title, String detail) {
        return new CrmRuleException(HttpStatus.UNPROCESSABLE_ENTITY, code, title, detail,
                List.of(), Map.of());
    }

    public static CrmRuleException leadConverted() {
        return rule("LEAD_CONVERTED", "Lead converted",
                "This lead became a member and can no longer be changed.");
    }

    public static CrmRuleException alreadyConverted() {
        return rule("LEAD_ALREADY_CONVERTED", "Lead already converted",
                "This lead has already been converted to a member.");
    }

    private static List<FieldProblem> sorted(List<FieldProblem> problems) {
        return problems.stream().distinct()
                .sorted(Comparator.comparing(FieldProblem::field)
                        .thenComparing(FieldProblem::code))
                .toList();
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

    public Map<String, Object> getExtensions() {
        return extensions;
    }
}
