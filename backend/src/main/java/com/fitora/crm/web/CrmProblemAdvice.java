package com.fitora.crm.web;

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
import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.CrmRuleException.FieldProblem;
import com.fitora.member.api.MemberNotFoundException;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberValidationException;

import jakarta.servlet.http.HttpServletRequest;

/**
 * RFC 7807 errors for the CRM endpoints (docs/api/auth.md#errors--rfc-7807-problemdetail):
 * {@code application/problem+json} with a stable {@code code} and, for input validation and
 * uniqueness clashes, {@code fieldErrors[{field, message, code}]}. Errors of the member module
 * (conversion) keep their status, code, field paths and extensions. Limited to this package.
 *
 * <p>TODO(F6): delete once the shared ProblemDetail handler in common is merged; keep the codes.
 */
@RestControllerAdvice(basePackageClasses = LeadController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CrmProblemAdvice {

    /** One entry of {@code fieldErrors}. */
    public record FieldErrorItem(String field, String message, String code) {
    }

    private static final Map<String, String> FIELD_MESSAGES = Map.ofEntries(
            Map.entry(CrmFieldRules.REQUIRED, "This field is required."),
            Map.entry(CrmFieldRules.TOO_LONG, "This value is too long."),
            Map.entry(CrmFieldRules.INVALID_FORMAT, "This value has the wrong format."),
            Map.entry(CrmFieldRules.INVALID_PHONE, "Use international format, e.g. +94771234567."),
            Map.entry(CrmFieldRules.INVALID_EMAIL, "Enter a valid email address."),
            Map.entry(CrmFieldRules.INVALID_SORT, "This field can't be sorted on."),
            Map.entry(CrmFieldRules.OUT_OF_RANGE, "This value is out of range."),
            Map.entry(CrmFieldRules.IN_FUTURE, "This can't be in the future."),
            Map.entry(CrmFieldRules.BRANCH_NOT_IN_TENANT, "This branch is not part of this gym."),
            Map.entry("LEAD_PHONE_EXISTS", "Another open lead already has this phone number."),
            // Member registration codes (docs/api/members.md#field-rules), seen on convert.
            Map.entry("INVALID_NIC", "Enter a valid NIC."),
            Map.entry("INVALID_PASSPORT", "Enter a valid passport number."),
            Map.entry("INVALID_LICENCE", "Enter a valid driving licence number."),
            Map.entry("MIN_ONE", "Add at least one."),
            Map.entry("TOO_MANY", "Too many entries."),
            Map.entry("ID_NUMBER_ALREADY_EXISTS", "A member with this ID number already exists."));

    /** Unique indexes of V202612081500__crm_init.sql, for a clash that slipped past the checks. */
    private static final String OPEN_PHONE_INDEX = "ux_lead_tenant_open_phone";
    private static final String CONVERTED_MEMBER_INDEX = "ux_lead_tenant_converted_member";

    @ExceptionHandler(CrmRuleException.class)
    ResponseEntity<ProblemDetail> rule(CrmRuleException ex, HttpServletRequest request) {
        ProblemDetail body = problem(ex.getStatus(), ex.getCode(), ex.getTitle(), ex.getMessage(),
                request);
        if (ex.getStatus() == HttpStatus.BAD_REQUEST || !ex.getFieldProblems().isEmpty()) {
            body.setProperty("fieldErrors", items(ex.getFieldProblems()));
        }
        ex.getExtensions().forEach(body::setProperty);
        return respond(body);
    }

    /** Invalid member fields on convert: same paths and codes as member registration. */
    @ExceptionHandler(MemberValidationException.class)
    ResponseEntity<ProblemDetail> memberValidation(MemberValidationException ex,
            HttpServletRequest request) {
        List<FieldProblem> problems = ex.getFieldProblems().stream()
                .map(p -> new FieldProblem(p.field(), p.code()))
                .toList();
        String code = ex.getCode() == null ? "VALIDATION_FAILED" : ex.getCode();
        return rule(new CrmRuleException(HttpStatus.BAD_REQUEST, code,
                "Validation failed", ex.getMessage(), problems, Map.of()), request);
    }

    /** A member rule on convert, e.g. {@code 409 ID_NUMBER_ALREADY_EXISTS} with its extensions. */
    @ExceptionHandler(MemberRuleException.class)
    ResponseEntity<ProblemDetail> memberRule(MemberRuleException ex, HttpServletRequest request) {
        List<FieldProblem> problems = new ArrayList<>(ex.getFieldProblems().stream()
                .map(p -> new FieldProblem(p.field(), p.code()))
                .toList());
        if (problems.isEmpty() && "ID_NUMBER_ALREADY_EXISTS".equals(ex.getCode())) {
            problems.add(new FieldProblem("idNumber", ex.getCode()));
        }
        String title = ex.getTitle() == null ? "Member rule" : ex.getTitle();
        return rule(new CrmRuleException(ex.getStatus(), ex.getCode(), title, ex.getMessage(),
                problems, ex.getExtensions()), request);
    }

    @ExceptionHandler(MemberNotFoundException.class)
    ResponseEntity<ProblemDetail> memberNotFound(MemberNotFoundException ex,
            HttpServletRequest request) {
        return rule(new CrmRuleException(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND",
                "Member not found", ex.getMessage(), List.of(), Map.of()), request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadableBody(HttpMessageNotReadableException ex,
            HttpServletRequest request) {
        List<FieldProblem> problems = new ArrayList<>();
        if (ex.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            problems.add(new FieldProblem(RequestBodies.path(mapping),
                    CrmFieldRules.INVALID_FORMAT));
        }
        return rule(CrmRuleException.validation("The request body is malformed.", problems),
                request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> typeMismatch(MethodArgumentTypeMismatchException ex,
            HttpServletRequest request) {
        if (ex.getParameter().hasParameterAnnotation(PathVariable.class)) {
            // Not a UUID, so it can't be a lead or a follow-up.
            return rule("followUpId".equals(ex.getName()) ? CrmRuleException.followUpNotFound()
                    : CrmRuleException.leadNotFound(), request);
        }
        return rule(CrmRuleException.validation("A parameter has the wrong format.",
                List.of(new FieldProblem(ex.getName(), CrmFieldRules.INVALID_FORMAT))), request);
    }

    /** Backstop for a uniqueness clash that slipped past the service's checks (a race). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integrityViolation(DataIntegrityViolationException ex,
            HttpServletRequest request) {
        if (ex.getCause() instanceof ConstraintViolationException cve
                && cve.getConstraintName() != null) {
            String name = cve.getConstraintName().toLowerCase(Locale.ROOT);
            if (name.contains(OPEN_PHONE_INDEX)) {
                return rule(CrmRuleException.phoneExists(null), request);
            }
            if (name.contains(CONVERTED_MEMBER_INDEX)) {
                return rule(CrmRuleException.alreadyConverted(), request);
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
}
