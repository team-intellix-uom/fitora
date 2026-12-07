package com.fitora.member.web;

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
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.HandlerMapping;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.fitora.member.service.MemberNotFoundException;
import com.fitora.member.service.MemberRuleException;
import com.fitora.member.service.MemberValidationException;

import jakarta.servlet.http.HttpServletRequest;

/**
 * RFC 7807 errors for the member endpoints (docs/api/auth.md#errors--rfc-7807-problemdetail):
 * {@code application/problem+json} with a stable {@code code} and, for input validation,
 * {@code fieldErrors[{field, message, code}]}. Limited to this package.
 *
 * <p>TODO(F6): delete once the shared ProblemDetail handler in common is merged; keep the codes.
 */
@RestControllerAdvice(basePackageClasses = MemberController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class MemberProblemAdvice {

    /** One entry of {@code fieldErrors}. */
    public record FieldErrorItem(String field, String message, String code) {
    }

    private static final String DUPLICATE_ID_INDEX = "ux_member_tenant_id_number";

    /** Route pattern of a list-body endpoint to the field name of its list. */
    private static final Map<String, String> LIST_BODY_FIELDS = Map.of(
            "/api/v1/members/{id}/emergency-contacts", "emergencyContacts",
            "/api/v1/members/{id}/health-warnings", "healthWarnings");

    private static final Map<String, String> FIELD_MESSAGES = Map.ofEntries(
            Map.entry("REQUIRED", "This field is required."),
            Map.entry("TOO_LONG", "This value is too long."),
            Map.entry("INVALID_PHONE", "Enter a valid phone number."),
            Map.entry("INVALID_EMAIL", "Enter a valid email address."),
            Map.entry("INVALID_NIC", "Enter a valid NIC number."),
            Map.entry("INVALID_PASSPORT", "Enter a valid passport number."),
            Map.entry("INVALID_LICENCE", "Enter a valid driving licence number."),
            Map.entry("IN_FUTURE", "The date can't be in the future."),
            Map.entry("OUT_OF_RANGE", "The member must be 10 to 120 years old."),
            Map.entry("MIN_ONE", "Add at least one."),
            Map.entry("TOO_MANY", "Too many entries."),
            Map.entry("INVALID_STATUS", "Status must be ACTIVE or INACTIVE."),
            Map.entry("INVALID_SORT", "This field can't be sorted on."),
            Map.entry("INVALID_FORMAT", "This value has the wrong format."),
            Map.entry("BRANCH_NOT_IN_TENANT", "This branch doesn't belong to this gym."),
            Map.entry("TRAINER_NOT_ELIGIBLE",
                    "This trainer can't take members from this member's branch."));

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> invalidBody(MethodArgumentNotValidException ex,
            HttpServletRequest request) {
        List<FieldErrorItem> fieldErrors = new ArrayList<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(e -> fieldErrors.add(item(e.getField(), e.getDefaultMessage())));
        ex.getBindingResult().getGlobalErrors()
                .forEach(e -> fieldErrors.add(item(e.getObjectName(), e.getDefaultMessage())));
        return validationFailed("VALIDATION_FAILED", "Some fields are invalid.", fieldErrors, request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadableBody(HttpMessageNotReadableException ex,
            HttpServletRequest request) {
        List<FieldErrorItem> fieldErrors = new ArrayList<>();
        if (ex.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            fieldErrors.add(item(listField(request) + jsonPath(mapping.getPath()), "INVALID_FORMAT"));
        }
        return validationFailed("VALIDATION_FAILED", "The request body is malformed.", fieldErrors,
                request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> typeMismatch(MethodArgumentTypeMismatchException ex,
            HttpServletRequest request) {
        if (ex.getParameter().hasParameterAnnotation(PathVariable.class)) {
            // Not a UUID, so it can't be a note or a member of this tenant.
            if ("noteId".equals(ex.getName())) {
                return respond(problem(HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND", "Note not found",
                        "No such note on this member.", request));
            }
            return notFound(new MemberNotFoundException(), request);
        }
        return validationFailed("VALIDATION_FAILED", "A parameter has the wrong format.",
                List.of(item(ex.getName(), "INVALID_FORMAT")), request);
    }

    @ExceptionHandler(MemberValidationException.class)
    ResponseEntity<ProblemDetail> invalidFields(MemberValidationException ex,
            HttpServletRequest request) {
        List<FieldErrorItem> fieldErrors = ex.getFieldProblems().stream()
                .map(p -> item(p.field(), p.code()))
                .toList();
        return validationFailed(ex.getCode(), ex.getMessage(), fieldErrors, request);
    }

    @ExceptionHandler(MemberNotFoundException.class)
    ResponseEntity<ProblemDetail> notFound(MemberNotFoundException ex, HttpServletRequest request) {
        return respond(problem(HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND", "Member not found",
                ex.getMessage(), request));
    }

    @ExceptionHandler(MemberRuleException.class)
    ResponseEntity<ProblemDetail> brokenRule(MemberRuleException ex, HttpServletRequest request) {
        ProblemDetail body = problem(ex.getStatus(), ex.getCode(), ex.getTitle(), ex.getMessage(),
                request);
        ex.getExtensions().forEach(body::setProperty);
        if (!ex.getFieldProblems().isEmpty()) {
            body.setProperty("fieldErrors", ex.getFieldProblems().stream()
                    .map(p -> item(p.field(), p.code()))
                    .toList());
        }
        return respond(body);
    }

    /**
     * Backstop for a duplicate ID that slipped past the locked check. The transaction is already
     * aborted, so the existing member can't be looked up for the extensions.
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integrityViolation(DataIntegrityViolationException ex,
            HttpServletRequest request) {
        if (ex.getCause() instanceof ConstraintViolationException cve
                && DUPLICATE_ID_INDEX.equalsIgnoreCase(cve.getConstraintName())) {
            return respond(problem(HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS",
                    "ID number already registered",
                    "Another member of this gym is registered with the same ID.", request));
        }
        throw ex;
    }

    private static ResponseEntity<ProblemDetail> validationFailed(String code, String detail,
            List<FieldErrorItem> fieldErrors, HttpServletRequest request) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, code,
                "VALIDATION_FAILED".equals(code) ? "Validation failed" : "Invalid request", detail,
                request);
        body.setProperty("fieldErrors", fieldErrors);
        return respond(body);
    }

    private static ProblemDetail problem(HttpStatus status, String code, String title, String detail,
            HttpServletRequest request) {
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

    private static FieldErrorItem item(String field, String code) {
        return new FieldErrorItem(field, FIELD_MESSAGES.getOrDefault(code, "This value is invalid."),
                code);
    }

    /**
     * For an endpoint whose body is a bare JSON array, the property the profile knows that list by
     * (so {@code [0].phone} is reported as {@code emergencyContacts[0].phone}); otherwise "".
     */
    private static String listField(HttpServletRequest request) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        return pattern == null ? "" : LIST_BODY_FIELDS.getOrDefault(pattern.toString(), "");
    }

    /** Jackson path to the request property path, e.g. {@code emergencyContacts[0].phone}. */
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
