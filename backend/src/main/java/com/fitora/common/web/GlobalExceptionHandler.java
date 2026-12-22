package com.fitora.common.web;

import java.lang.reflect.Array;
import java.net.URI;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.core.MethodParameter;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.annotation.Order;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import com.fasterxml.jackson.databind.JsonMappingException;
import com.fitora.common.api.ApiException;

import jakarta.persistence.OptimisticLockException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.ElementKind;
import jakarta.validation.Path;

/**
 * RFC 7807 errors for every endpoint (docs/api/auth.md#errors--rfc-7807-problemdetail):
 * {@code application/problem+json} with a stable {@code code} and, for {@code 400}, a
 * {@code fieldErrors[{field, message, code}]} list.
 *
 * <ul>
 *   <li>{@link ApiException} and subclasses: their status, code and extensions.
 *   <li>Invalid input (Bean Validation, unreadable body, wrong parameter type, missing parameter):
 *       {@code 400 VALIDATION_FAILED}. A non-UUID path id is {@code 404 NOT_FOUND}.
 *   <li>Optimistic locking: {@code 409 CONCURRENT_UPDATE}. Upload too large:
 *       {@code 422 FILE_TOO_LARGE}.
 *   <li>Access denied: {@code 403 FORBIDDEN}; not signed in: {@code 401 UNAUTHENTICATED}.
 *   <li>Other Spring MVC errors keep their status (405, 415, ...) and get a code from it.
 *   <li>Anything else: {@code 500 INTERNAL_ERROR}; the details are logged, never returned.
 * </ul>
 *
 * <p>Lowest precedence: a module's own advice (e.g. {@code CrmProblemAdvice}) still handles its
 * exceptions first.
 */
@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** One entry of {@code fieldErrors}. */
    public record FieldErrorItem(String field, String message, String code) {
    }

    public static final String VALIDATION_FAILED = "VALIDATION_FAILED";
    public static final String REQUIRED = "REQUIRED";
    public static final String TOO_SHORT = "TOO_SHORT";
    public static final String TOO_LONG = "TOO_LONG";
    public static final String INVALID_EMAIL = "INVALID_EMAIL";
    public static final String INVALID_FORMAT = "INVALID_FORMAT";
    public static final String OUT_OF_RANGE = "OUT_OF_RANGE";
    public static final String INVALID = "INVALID";

    private static final String PROBLEM_TYPE_BASE = "https://fitora.lk/problems/";
    private static final String GENERIC_500_DETAIL = "Something went wrong.";

    // Spring Security is not a dependency yet: matched by name so @PreAuthorize denials
    // don't become 500s once it is.
    private static final String ACCESS_DENIED =
            "org.springframework.security.access.AccessDeniedException";
    private static final String AUTHENTICATION =
            "org.springframework.security.core.AuthenticationException";

    /** A Bean Validation message that is already a field code, e.g. {@code INVALID_PHONE}. */
    private static final Pattern CODE = Pattern.compile("[A-Z][A-Z0-9_]*");

    private static final Map<String, String> FIELD_MESSAGES = Map.of(
            REQUIRED, "This field is required.",
            TOO_SHORT, "This value is too short.",
            TOO_LONG, "This value is too long.",
            INVALID_EMAIL, "Enter a valid email address.",
            INVALID_FORMAT, "This value has the wrong format.",
            OUT_OF_RANGE, "This value is out of range.",
            INVALID, "This value is invalid.");

    /** A field problem before it becomes a {@link FieldErrorItem}. */
    private record Violation(String field, String constraint, String message, Object rejected,
            Map<String, Object> attributes) {

        static Violation of(String field, ConstraintViolation<?> v) {
            return new Violation(field,
                    v.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName(),
                    v.getMessage(), v.getInvalidValue(), v.getConstraintDescriptor().getAttributes());
        }

        static Violation of(FieldError error) {
            if (error.contains(ConstraintViolation.class)) {
                return of(error.getField(), error.unwrap(ConstraintViolation.class));
            }
            return new Violation(error.getField(), error.getCode(), error.getDefaultMessage(),
                    error.getRejectedValue(), Map.of());
        }

        static Violation code(String field, String code) {
            return new Violation(field, null, code, null, Map.of());
        }
    }

    // ---- Fitora exceptions -------------------------------------------------------------------

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ProblemDetail> api(ApiException ex, HttpServletRequest request) {
        ProblemDetail body = problem(ex.getStatus(), ex.getCode(), ex.getTitle(), ex.getMessage(),
                request.getRequestURI());
        ex.getExtensions().forEach(body::setProperty);
        return respond(body);
    }

    // ---- Invalid input -----------------------------------------------------------------------

    /** Bean Validation outside the web layer, e.g. a {@code @Validated} service. */
    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ProblemDetail> constraintViolation(ConstraintViolationException ex,
            HttpServletRequest request) {
        List<Violation> violations = ex.getConstraintViolations().stream()
                .map(v -> Violation.of(propertyPath(v.getPropertyPath()), v))
                .toList();
        return respond(validation("Some fields are invalid.", violations,
                request.getRequestURI()));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<Violation> violations = ex.getBindingResult().getFieldErrors().stream()
                .map(Violation::of)
                .toList();
        return handleExceptionInternal(ex, validation("Some fields are invalid.", violations,
                uri(request)), headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        List<Violation> violations = new ArrayList<>();
        for (ParameterValidationResult result : ex.getParameterValidationResults()) {
            if (result instanceof ParameterErrors errors) {
                errors.getFieldErrors().forEach(e -> violations.add(Violation.of(e)));
                continue;
            }
            String field = parameterName(result.getMethodParameter());
            for (MessageSourceResolvable error : result.getResolvableErrors()) {
                violations.add(violation(field, result, error));
            }
        }
        return handleExceptionInternal(ex, validation("Some parameters are invalid.", violations,
                uri(request)), headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        List<Violation> violations = new ArrayList<>();
        if (ex.getCause() instanceof JsonMappingException mapping && !mapping.getPath().isEmpty()) {
            violations.add(Violation.code(jsonPath(mapping.getPath()), INVALID_FORMAT));
        }
        return handleExceptionInternal(ex, validation("The request body is malformed.", violations,
                uri(request)), headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleTypeMismatch(TypeMismatchException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String field = ex.getPropertyName();
        if (ex instanceof MethodArgumentTypeMismatchException mismatch) {
            if (mismatch.getParameter().hasParameterAnnotation(PathVariable.class)) {
                // Not a UUID (or the wrong type), so no such record can exist.
                return handleExceptionInternal(ex, problem(HttpStatus.NOT_FOUND, "NOT_FOUND",
                        "Not found", "No such record.", uri(request)), headers,
                        HttpStatus.NOT_FOUND, request);
            }
            field = mismatch.getName();
        }
        return handleExceptionInternal(ex, validation("A parameter has the wrong format.",
                List.of(Violation.code(field, INVALID_FORMAT)), uri(request)), headers,
                HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestParameter(
            MissingServletRequestParameterException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        return handleExceptionInternal(ex, validation("A required parameter is missing.",
                List.of(Violation.code(ex.getParameterName(), REQUIRED)), uri(request)), headers,
                HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleMissingServletRequestPart(
            MissingServletRequestPartException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return handleExceptionInternal(ex, validation("A required part is missing.",
                List.of(Violation.code(ex.getRequestPartName(), REQUIRED)), uri(request)), headers,
                HttpStatus.BAD_REQUEST, request);
    }

    // ---- State and limits --------------------------------------------------------------------

    @ExceptionHandler({OptimisticLockingFailureException.class, OptimisticLockException.class})
    ResponseEntity<ProblemDetail> optimisticLock(Exception ex, HttpServletRequest request) {
        return respond(problem(HttpStatus.CONFLICT, "CONCURRENT_UPDATE", "Changed by someone else",
                "Someone else changed this record. Reload it and try again.",
                request.getRequestURI()));
    }

    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(
            MaxUploadSizeExceededException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return handleExceptionInternal(ex, problem(HttpStatus.UNPROCESSABLE_ENTITY,
                "FILE_TOO_LARGE", "File too large", "The file is larger than allowed.",
                uri(request)), headers, HttpStatus.UNPROCESSABLE_ENTITY, request);
    }

    // ---- Everything else ---------------------------------------------------------------------

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception ex, HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (isA(ex, ACCESS_DENIED)) {
            return respond(problem(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                    "Your role has no access to this.", uri));
        }
        if (isA(ex, AUTHENTICATION)) {
            return respond(problem(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Unauthenticated",
                    "Sign in to continue.", uri));
        }
        ResponseStatus annotated =
                AnnotatedElementUtils.findMergedAnnotation(ex.getClass(), ResponseStatus.class);
        if (annotated != null && !annotated.code().is5xxServerError()) {
            HttpStatus status = annotated.code();
            String detail = annotated.reason().isEmpty() ? status.getReasonPhrase()
                    : annotated.reason();
            return respond(problem(status, codeFor(status), status.getReasonPhrase(), detail, uri));
        }
        LOG.error("Unexpected error on {} {}", request.getMethod(), uri, ex);
        return respond(problem(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                "Internal error", GENERIC_500_DETAIL, uri));
    }

    /** Gives the bodies Spring MVC builds itself a {@code code}, type and instance. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body,
            HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        ResponseEntity<Object> response =
                super.handleExceptionInternal(ex, body, headers, statusCode, request);
        if (response != null && response.getBody() instanceof ProblemDetail problem
                && (problem.getProperties() == null
                        || !problem.getProperties().containsKey("code"))) {
            if (statusCode.is5xxServerError()) {
                LOG.error("Request failed on {}", uri(request), ex);
                problem.setDetail(GENERIC_500_DETAIL);
            }
            String code = codeFor(statusCode);
            decorate(problem, code, uri(request));
            if (statusCode.value() == HttpStatus.BAD_REQUEST.value()) {
                problem.setProperty("fieldErrors", List.of());
            }
        }
        return response;
    }

    // ---- Helpers -----------------------------------------------------------------------------

    private static ProblemDetail problem(HttpStatusCode status, String code, String title,
            String detail, String instance) {
        ProblemDetail body = ProblemDetail.forStatusAndDetail(status, detail);
        body.setTitle(title);
        decorate(body, code, instance);
        return body;
    }

    private static void decorate(ProblemDetail body, String code, String instance) {
        body.setType(URI.create(PROBLEM_TYPE_BASE + code.toLowerCase(Locale.ROOT).replace('_', '-')));
        if (instance != null) {
            body.setInstance(URI.create(instance));
        }
        body.setProperty("code", code);
    }

    private static ProblemDetail validation(String detail, List<Violation> violations,
            String instance) {
        ProblemDetail body = problem(HttpStatus.BAD_REQUEST, VALIDATION_FAILED,
                "Validation failed", detail, instance);
        body.setProperty("fieldErrors", violations.stream()
                .map(GlobalExceptionHandler::item)
                .distinct()
                .sorted(Comparator.comparing(FieldErrorItem::field)
                        .thenComparing(FieldErrorItem::code))
                .toList());
        return body;
    }

    private static FieldErrorItem item(Violation v) {
        boolean messageIsCode = v.message() != null && CODE.matcher(v.message()).matches();
        String code = messageIsCode ? v.message() : fieldCode(v);
        String message = FIELD_MESSAGES.get(code);
        if (message == null) {
            message = messageIsCode || v.message() == null || v.message().isBlank()
                    ? FIELD_MESSAGES.get(INVALID) : v.message();
        }
        return new FieldErrorItem(v.field(), message, code);
    }

    /** The field code for a Bean Validation constraint, by its annotation's simple name. */
    private static String fieldCode(Violation v) {
        if (v.constraint() == null) {
            return INVALID;
        }
        return switch (v.constraint()) {
            case "NotNull", "NotBlank", "NotEmpty" -> REQUIRED;
            case "Size", "Length" -> isTooShort(v.rejected(), v.attributes().get("min"))
                    ? TOO_SHORT : TOO_LONG;
            case "Email" -> INVALID_EMAIL;
            case "Pattern", "typeMismatch" -> INVALID_FORMAT;
            case "Min", "Max", "DecimalMin", "DecimalMax", "Positive", "PositiveOrZero",
                    "Negative", "NegativeOrZero", "Digits", "Range", "Past", "PastOrPresent",
                    "Future", "FutureOrPresent" -> OUT_OF_RANGE;
            default -> INVALID;
        };
    }

    private static boolean isTooShort(Object value, Object min) {
        if (!(min instanceof Number minimum) || value == null) {
            return false;
        }
        int length;
        if (value instanceof CharSequence text) {
            length = text.length();
        } else if (value instanceof Collection<?> collection) {
            length = collection.size();
        } else if (value instanceof Map<?, ?> map) {
            length = map.size();
        } else if (value.getClass().isArray()) {
            length = Array.getLength(value);
        } else {
            return false;
        }
        return length < minimum.intValue();
    }

    private static Violation violation(String field, ParameterValidationResult result,
            MessageSourceResolvable error) {
        try {
            return Violation.of(field, result.unwrap(error, ConstraintViolation.class));
        } catch (IllegalArgumentException notAViolation) {
            String[] codes = error.getCodes();
            String constraint = codes == null || codes.length == 0 ? null : codes[codes.length - 1];
            return new Violation(field, constraint, error.getDefaultMessage(),
                    result.getArgument(), Map.of());
        }
    }

    /** The request name of a parameter: {@code @RequestParam("q")} is {@code q}. */
    private static String parameterName(MethodParameter parameter) {
        RequestParam param = parameter.getParameterAnnotation(RequestParam.class);
        if (param != null && !param.name().isEmpty()) {
            return param.name();
        }
        PathVariable path = parameter.getParameterAnnotation(PathVariable.class);
        if (path != null && !path.name().isEmpty()) {
            return path.name();
        }
        RequestHeader header = parameter.getParameterAnnotation(RequestHeader.class);
        if (header != null && !header.name().isEmpty()) {
            return header.name();
        }
        return parameter.getParameterName();
    }

    /** {@code create.arg0.email} without the method node: {@code arg0.email}. */
    private static String propertyPath(Path path) {
        StringBuilder field = new StringBuilder();
        for (Path.Node node : path) {
            if (node.getKind() == ElementKind.METHOD || node.getKind() == ElementKind.CONSTRUCTOR
                    || node.getName() == null) {
                continue;
            }
            if (!field.isEmpty()) {
                field.append('.');
            }
            field.append(node.getName());
            if (node.getIndex() != null) {
                field.append('[').append(node.getIndex()).append(']');
            }
        }
        return field.toString();
    }

    /** Jackson path to the request property path, e.g. {@code address.city} or {@code items[0]}. */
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

    /** The code for a status Spring MVC chose, e.g. {@code 405 METHOD_NOT_ALLOWED}. */
    static String codeFor(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> VALIDATION_FAILED;
            case 401 -> "UNAUTHENTICATED";
            case 429 -> "RATE_LIMITED";
            default -> {
                if (status.is5xxServerError() && status.value() != 503) {
                    yield "INTERNAL_ERROR";
                }
                HttpStatus known = HttpStatus.resolve(status.value());
                yield known == null ? "ERROR" : known.name();
            }
        };
    }

    private static boolean isA(Throwable ex, String className) {
        for (Class<?> type = ex.getClass(); type != null; type = type.getSuperclass()) {
            if (type.getName().equals(className)) {
                return true;
            }
        }
        return false;
    }

    private static String uri(WebRequest request) {
        return request instanceof ServletWebRequest servlet
                ? servlet.getRequest().getRequestURI() : null;
    }

    private static ResponseEntity<ProblemDetail> respond(ProblemDetail body) {
        return ResponseEntity.status(body.getStatus()).body(body);
    }
}
