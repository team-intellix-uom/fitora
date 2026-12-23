package com.fitora.member.api;

import java.util.List;
import java.util.Map;

import com.fitora.member.api.MemberValidationException.FieldProblem;

/** Field problems as the {@code fieldErrors} of a ProblemDetail, with their English messages. */
final class MemberFieldErrors {

    /** The ProblemDetail member the items go in. */
    static final String PROPERTY = "fieldErrors";

    /** One entry of {@code fieldErrors}. */
    record Item(String field, String message, String code) {
    }

    private static final Map<String, String> MESSAGES = Map.ofEntries(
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

    private MemberFieldErrors() {
    }

    static List<Item> of(List<FieldProblem> problems) {
        return problems.stream()
                .map(p -> new Item(p.field(),
                        MESSAGES.getOrDefault(p.code(), "This value is invalid."), p.code()))
                .toList();
    }
}
