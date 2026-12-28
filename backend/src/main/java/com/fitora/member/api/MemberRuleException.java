package com.fitora.member.api;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.common.api.ApiException;
import com.fitora.member.api.MemberValidationException.FieldProblem;

/**
 * A broken business rule or uniqueness clash with its stable {@code code} (docs/api/members.md),
 * e.g. {@code 422 MEMBER_ARCHIVED} or {@code 409 ID_NUMBER_ALREADY_EXISTS}. {@code extensions}
 * become extra ProblemDetail members; field problems are among them as {@code fieldErrors}.
 *
 * <p>An {@link ApiException} rather than a {@code BusinessRuleException}, because the status can
 * also be 409.
 */
public class MemberRuleException extends ApiException {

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
        super(status, code, title, detail, withFieldErrors(extensions, fieldProblems));
        this.fieldProblems = List.copyOf(fieldProblems);
    }

    /** Empty unless the rule belongs to particular fields. */
    public List<FieldProblem> getFieldProblems() {
        return fieldProblems;
    }

    private static Map<String, Object> withFieldErrors(Map<String, Object> extensions,
            List<FieldProblem> fieldProblems) {
        if (fieldProblems.isEmpty()) {
            return extensions;
        }
        Map<String, Object> all = new HashMap<>(extensions);
        all.put(MemberFieldErrors.PROPERTY, MemberFieldErrors.of(fieldProblems));
        return all;
    }
}
