package com.fitora.crm.service;

/** The {@code due} filter of the follow-up work queue (docs/api/crm.md). */
public enum QueueDue {
    /** {@code dueAt} before now. */
    OVERDUE,
    /** {@code dueAt} before tomorrow 00:00 (overdue included), as {@code followups_due}. */
    DUE,
    /** {@code dueAt} now or later. */
    UPCOMING
}
