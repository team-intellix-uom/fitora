package com.fitora.member.web;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import org.springframework.stereotype.Component;

import com.fitora.member.service.MemberValidationException;
import com.fitora.member.service.MemberValidationException.FieldProblem;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

/**
 * Validates a request body that is a JSON array (e.g. {@code PUT /{id}/emergency-contacts}).
 * Bean Validation doesn't reach the items of a bare {@code List} body, so this runs it per item and
 * reports field paths as the profile uses them: {@code emergencyContacts[0].phone}, and the list
 * itself as {@code emergencyContacts} ({@code MIN_ONE}, {@code TOO_MANY}).
 */
@Component
class ListBodyValidator {

    private final Validator validator;

    ListBodyValidator(Validator validator) {
        this.validator = validator;
    }

    /**
     * Returns {@code items} unchanged when valid; otherwise throws {@code 400 VALIDATION_FAILED}.
     * A wrong size is reported alone, without checking the items.
     */
    <T> List<T> validate(List<T> items, String field, int min, int max) {
        if (items.size() < min) {
            throw invalid(List.of(new FieldProblem(field, "MIN_ONE")));
        }
        if (items.size() > max) {
            throw invalid(List.of(new FieldProblem(field, "TOO_MANY")));
        }
        List<FieldProblem> problems = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            String prefix = field + "[" + i + "]";
            T item = items.get(i);
            if (item == null) {
                problems.add(new FieldProblem(prefix, "REQUIRED"));
                continue;
            }
            validator.validate(item).stream()
                    .sorted(Comparator.comparing(v -> v.getPropertyPath().toString()))
                    .map(v -> new FieldProblem(prefix + "." + v.getPropertyPath(), code(v)))
                    .forEach(problems::add);
        }
        if (!problems.isEmpty()) {
            throw invalid(problems);
        }
        return items;
    }

    /** The constraint messages are the field codes (e.g. {@code message = "REQUIRED"}). */
    private static String code(ConstraintViolation<?> violation) {
        return violation.getMessage();
    }

    private static MemberValidationException invalid(List<FieldProblem> problems) {
        return new MemberValidationException("VALIDATION_FAILED", "Some fields are invalid.",
                problems);
    }
}
