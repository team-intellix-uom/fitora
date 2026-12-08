package com.fitora.crm.service;

import static com.fitora.crm.domain.CrmFieldRules.IN_FUTURE;
import static com.fitora.crm.domain.CrmFieldRules.MAX_SCHEDULE_DAYS;
import static com.fitora.crm.domain.CrmFieldRules.NOTES_MAX;
import static com.fitora.crm.domain.CrmFieldRules.OUT_OF_RANGE;
import static com.fitora.crm.domain.CrmFieldRules.REQUIRED;
import static com.fitora.crm.domain.CrmFieldRules.TOO_LONG;

import java.time.Duration;
import java.time.Instant;

import org.springframework.stereotype.Component;

/** Field rules of follow-up bodies (docs/api/crm.md#field-rules-and-fielderrors-codes). */
@Component
public class FollowUpRules {

    private final CrmTime time;

    public FollowUpRules(CrmTime time) {
        this.time = time;
    }

    /** A follow-up to schedule: channel and due time required, at most a year ahead. */
    void checkPlan(FollowUpPlan plan, String prefix, FieldProblems problems) {
        if (plan.channel() == null) {
            problems.add(prefix + "channel", REQUIRED);
        }
        checkDueAt(plan.dueAt(), prefix + "dueAt", problems);
    }

    void checkDueAt(Instant dueAt, String field, FieldProblems problems) {
        if (dueAt == null) {
            problems.add(field, REQUIRED);
        } else if (dueAt.isAfter(time.now().plus(Duration.ofDays(MAX_SCHEDULE_DAYS)))) {
            problems.add(field, OUT_OF_RANGE);
        }
    }

    /** A completion time: optional, not in the future. */
    void checkCompletedAt(Instant completedAt, String field, FieldProblems problems) {
        if (completedAt != null && completedAt.isAfter(time.now())) {
            problems.add(field, IN_FUTURE);
        }
    }

    void checkNotes(String notes, String field, FieldProblems problems) {
        if (notes != null && notes.length() > NOTES_MAX) {
            problems.add(field, TOO_LONG);
        }
    }
}
