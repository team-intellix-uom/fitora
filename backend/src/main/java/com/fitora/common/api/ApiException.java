package com.fitora.common.api;

import java.util.Map;
import java.util.Objects;

import org.springframework.http.HttpStatus;

/**
 * An error with an HTTP status and a stable {@code code} (UPPER_SNAKE, docs/api/auth.md#errors). The
 * shared {@code GlobalExceptionHandler} renders it as an RFC 7807 ProblemDetail: {@code title},
 * {@code detail} (the message), {@code code}, and each entry of {@code extensions} as an extra
 * member (e.g. {@code existingMemberId}).
 *
 * <p>Prefer the subclasses: {@link NotFoundException} (404), {@link ConflictException} (409) and
 * {@link BusinessRuleException} (422).
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final String title;
    private final Map<String, Object> extensions;

    public ApiException(HttpStatus status, String code, String title, String detail) {
        this(status, code, title, detail, Map.of());
    }

    public ApiException(HttpStatus status, String code, String title, String detail,
            Map<String, Object> extensions) {
        super(detail);
        this.status = Objects.requireNonNull(status, "status");
        this.code = Objects.requireNonNull(code, "code");
        this.title = title == null ? status.getReasonPhrase() : title;
        this.extensions = Map.copyOf(extensions);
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

    public Map<String, Object> getExtensions() {
        return extensions;
    }
}
