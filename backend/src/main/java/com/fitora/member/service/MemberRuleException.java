package com.fitora.member.service;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.member.service.MemberValidationException.FieldProblem;

/**
 * A broken business rule or uniqueness clash with its stable {@code code} (docs/api/members.md),
 * e.g. {@code 422 MEMBER_ARCHIVED} or {@code 409 ID_NUMBER_ALREADY_EXISTS}. {@code extensions}
 * become extra ProblemDetail members.
 *
 * <p>TODO(F6): extend {@code BusinessRuleException} from common once merged.
 */
public class MemberRuleException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final String title;
    private final Map<String, Object> extensions;
    private final List<FieldProblem> fieldProblems;

    public MemberRuleException(HttpStatus status, String code, String title, String detail) {
        this(status, code, title, detail, Map.of());
    }

    public MemberRuleException(HttpStatus status, String code, String title, String detail,
            Map<String, Object> extensions) {
        this(status, code, title, detail, extensions, List.of());
    }

    /** A broken rule that also belongs to fields, rendered as {@code fieldErrors}. */
    public MemberRuleException(HttpStatus status, String code, String title, String detail,
            List<FieldProblem> fieldProblems) {
        this(status, code, title, detail, Map.of(), fieldProblems);
    }

    private MemberRuleException(HttpStatus status, String code, String title, String detail,
            Map<String, Object> extensions, List<FieldProblem> fieldProblems) {
        super(detail);
        this.status = status;
        this.code = code;
        this.title = title;
        this.extensions = Map.copyOf(extensions);
        this.fieldProblems = List.copyOf(fieldProblems);
    }

    /** Empty unless the rule belongs to particular fields. */
    public List<FieldProblem> getFieldProblems() {
        return fieldProblems;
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
