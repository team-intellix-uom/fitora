package com.fitora.tenant.web;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.service.TenantRuleException.FieldProblem;

import jakarta.servlet.http.HttpServletRequest;

/**
 * RFC 7807 errors for the tenant endpoints (docs/api/auth.md#errors--rfc-7807-problemdetail):
 * {@code application/problem+json} with a stable {@code code} and, for input validation and
 * uniqueness clashes, {@code fieldErrors[{field, message, code}]}. Limited to this package.
 *
 * <p>TODO(F6): delete once the shared ProblemDetail handler in common is merged; keep the codes.
 */
@RestControllerAdvice(basePackageClasses = PlatformTenantController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TenantProblemAdvice {

    /** One entry of {@code fieldErrors}. */
    public record FieldErrorItem(String field, String message, String code) {
    }

    /** Unique constraints of V202612081200__tenant_init.sql: the code and field they stand for. */
    private static final Map<String, FieldProblem> UNIQUE_CONSTRAINTS = Map.of(
            "uq_tenant_slug", new FieldProblem("gym.slug", "TENANT_SLUG_TAKEN"),
            "uq_tenant_owner_email", new FieldProblem("owner.email", "OWNER_EMAIL_TAKEN"),
            "uq_branch_tenant_code", new FieldProblem("code", "BRANCH_CODE_TAKEN"));

    private static final Map<String, String> FIELD_MESSAGES = Map.ofEntries(
            Map.entry(FieldRules.REQUIRED, "This field is required."),
            Map.entry(FieldRules.TOO_SHORT, "This value is too short."),
            Map.entry(FieldRules.TOO_LONG, "This value is too long."),
            Map.entry(FieldRules.INVALID_FORMAT, "This value has the wrong format."),
            Map.entry(FieldRules.INVALID_SLUG,
                    "Use lower-case letters, numbers and single hyphens."),
            Map.entry(FieldRules.INVALID_BRANCH_CODE,
                    "Use 2 to 10 characters: A to Z, 0 to 9 or hyphen."),
            Map.entry(FieldRules.INVALID_PHONE,
                    "Use international format, e.g. +94771234567."),
            Map.entry(FieldRules.INVALID_EMAIL, "Enter a valid email address."),
            Map.entry(FieldRules.INVALID_TIMEZONE, "Choose a valid time zone."),
            Map.entry(FieldRules.INVALID_SORT, "This field can't be sorted on."),
            Map.entry(FieldRules.OUT_OF_RANGE, "This value is out of range."),
            Map.entry("TENANT_SLUG_TAKEN", "Another gym already uses this slug."),
            Map.entry("OWNER_EMAIL_TAKEN", "This email already has an account."),
            Map.entry("BRANCH_CODE_TAKEN", "Another branch already uses this code."));

    @ExceptionHandler(TenantRuleException.class)
    ResponseEntity<ProblemDetail> rule(TenantRuleException ex, HttpServletRequest request) {
        ProblemDetail body = problem(ex.getStatus(), ex.getCode(), ex.getTitle(), ex.getMessage(),
                request);
        if (ex.getStatus() == HttpStatus.BAD_REQUEST || !ex.getFieldProblems().isEmpty()) {
            body.setProperty("fieldErrors", items(ex.getFieldProblems()));
        }
        return respond(body);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadableBody(HttpMessageNotReadableException ex,
            HttpServletRequest request) {
        List<FieldProblem> problems = new ArrayList<>();
        if (ex.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            problems.add(new FieldProblem(jsonPath(mapping.getPath()), FieldRules.INVALID_FORMAT));
        }
        return rule(TenantRuleException.validation("The request body is malformed.", problems),
                request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> typeMismatch(MethodArgumentTypeMismatchException ex,
            HttpServletRequest request) {
        if (ex.getParameter().hasParameterAnnotation(PathVariable.class)) {
            // Not a UUID, so it can't be a gym or a branch.
            boolean branch = ex.getParameter().getContainingClass() == BranchController.class;
            return rule(branch ? TenantRuleException.branchNotFound()
                    : TenantRuleException.tenantNotFound(), request);
        }
        return rule(TenantRuleException.validation("A parameter has the wrong format.",
                List.of(new FieldProblem(ex.getName(), FieldRules.INVALID_FORMAT))), request);
    }

    /** Backstop for a uniqueness clash that slipped past the service's checks (a race). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integrityViolation(DataIntegrityViolationException ex,
            HttpServletRequest request) {
        if (ex.getCause() instanceof ConstraintViolationException cve
                && cve.getConstraintName() != null) {
            FieldProblem clash = UNIQUE_CONSTRAINTS.get(
                    cve.getConstraintName().toLowerCase(Locale.ROOT));
            if (clash != null) {
                return rule(TenantRuleException.conflict(clash.code(), "Already in use",
                        FIELD_MESSAGES.get(clash.code()), clash.field()), request);
            }
        }
        throw ex;
    }

    private static ProblemDetail problem(HttpStatus status, String code, String title,
            String detail, HttpServletRequest request) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, detail);
        body.setType(URI.create("https://fitora.lk/problems/"
                + code.toLowerCase(Locale.ROOT).replace('_', '-')));
        body.setTitle(title);
        body.setInstance(URI.create(request.getRequestURI()));
        body.setProperty("code", code);
        return body;
    }

    private static ResponseEntity<ProblemDetail> respond(ProblemDetail body) {
        return ResponseEntity.status(body.getStatus()).body(body);
    }

    private static List<FieldErrorItem> items(List<FieldProblem> problems) {
        return problems.stream()
                .map(p -> new FieldErrorItem(p.field(),
                        FIELD_MESSAGES.getOrDefault(p.code(), "This value is invalid."),
                        p.code()))
                .toList();
    }

    /** Jackson path to the request property path, e.g. {@code gym.slug}. */
    private static String jsonPath(List<JsonMappingException.Reference> path) {
        StringBuilder field = new StringBuilder();
        for (JsonMappingException.Reference ref : path) {
            if (ref.getFieldName() != null) {
                if (!field.isEmpty()) {
                    field.append('.');
                }
                field.append(ref.getFieldName());
            } else if (ref.getIndex() >= 0) {
                field.append('[').append(ref.getIndex()).append(']');
            }
        }
        return field.toString();
    }
}
