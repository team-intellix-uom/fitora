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
import com.fitora.common.api.ApiException;
import com.fitora.common.api.ConflictException;
import com.fitora.member.api.MemberNotFoundException;
import com.fitora.member.api.MemberValidationException;
import com.fitora.member.api.MemberValidationException.FieldProblem;
import com.fitora.member.service.MemberNoteService;

import jakarta.servlet.http.HttpServletRequest;

/**
 * What the shared {@code GlobalExceptionHandler} doesn't render as docs/api/members.md says, for
 * the member endpoints only. Everything else, the member exceptions included, goes to the shared
 * handler.
 *
 * <ul>
 *   <li>Invalid bodies and parameters: the member module's field messages (e.g. for
 *       {@code INVALID_NIC}), and list bodies named by their list
 *       ({@code emergencyContacts[0].phone}).
 *   <li>An id that isn't a UUID: {@code MEMBER_NOT_FOUND} or {@code NOTE_NOT_FOUND}.
 *   <li>A duplicate ID caught by the unique index: {@code 409 ID_NUMBER_ALREADY_EXISTS}.
 * </ul>
 */
@RestControllerAdvice(basePackageClasses = MemberController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class MemberProblemAdvice {

    private static final String DUPLICATE_ID_INDEX = "ux_member_tenant_id_number";

    /** Route pattern of a list-body endpoint to the field name of its list. */
    private static final Map<String, String> LIST_BODY_FIELDS = Map.of(
            "/api/v1/members/{id}/emergency-contacts", "emergencyContacts",
            "/api/v1/members/{id}/health-warnings", "healthWarnings");

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> invalidBody(MethodArgumentNotValidException ex,
            HttpServletRequest request) {
        List<FieldProblem> problems = new ArrayList<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(e -> problems.add(new FieldProblem(e.getField(), e.getDefaultMessage())));
        ex.getBindingResult().getGlobalErrors()
                .forEach(e -> problems.add(new FieldProblem(e.getObjectName(), e.getDefaultMessage())));
        return invalid("Some fields are invalid.", problems, request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> unreadableBody(HttpMessageNotReadableException ex,
            HttpServletRequest request) {
        List<FieldProblem> problems = new ArrayList<>();
        if (ex.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            problems.add(new FieldProblem(listField(request) + jsonPath(mapping.getPath()), "INVALID_FORMAT"));
        }
        return invalid("The request body is malformed.", problems, request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> typeMismatch(MethodArgumentTypeMismatchException ex,
            HttpServletRequest request) {
        if (ex.getParameter().hasParameterAnnotation(PathVariable.class)) {
            // Not a UUID, so it can't be a note or a member of this tenant.
            if ("noteId".equals(ex.getName())) {
                return render(MemberNoteService.noteNotFound(), request);
            }
            return render(new MemberNotFoundException(), request);
        }
        return invalid("A parameter has the wrong format.",
                List.of(new FieldProblem(ex.getName(), "INVALID_FORMAT")), request);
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
            return render(new ConflictException("ID_NUMBER_ALREADY_EXISTS",
                    "ID number already registered",
                    "Another member of this gym is registered with the same ID."), request);
        }
        throw ex;
    }

    private static ResponseEntity<ProblemDetail> invalid(String detail, List<FieldProblem> problems,
            HttpServletRequest request) {
        return render(new MemberValidationException("VALIDATION_FAILED", detail, problems), request);
    }

    /** As the shared handler renders an {@link ApiException}. */
    private static ResponseEntity<ProblemDetail> render(ApiException ex, HttpServletRequest request) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(ex.getStatus(), ex.getMessage());
        body.setType(URI.create("https://fitora.lk/problems/"
                + ex.getCode().toLowerCase(Locale.ROOT).replace('_', '-')));
        body.setTitle(ex.getTitle());
        body.setInstance(URI.create(request.getRequestURI()));
        body.setProperty("code", ex.getCode());
        ex.getExtensions().forEach(body::setProperty);
        return ResponseEntity.status(ex.getStatus()).body(body);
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
