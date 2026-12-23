package com.fitora.notification.api;

import java.util.UUID;

/**
 * One reminder returned by {@link ReminderRule#due}. It goes either to a user (staff, e.g. a lead's
 * assigned receptionist) or to a member, whose portal user notification resolves; exactly one of
 * the two is set. Use {@link #toUser} or {@link #toMember}.
 *
 * @param recipientUserId the user who receives it, or {@code null} when {@code memberId} is set
 * @param memberId the member who receives it, or {@code null} when {@code recipientUserId} is set
 * @param type what it is about; required
 * @param title short headline; required, not blank
 * @param body one or two sentences; required, not blank
 * @param link relative app path the reminder opens, or {@code null}
 * @param dedupeKey required, not blank: rules run every day, and a reminder with the same key for
 *     the same recipient in the same tenant is delivered only once (patterns in docs/contracts.md,
 *     "Reminder rules")
 */
public record ReminderMessage(UUID recipientUserId, UUID memberId, NotificationType type,
        String title, String body, String link, String dedupeKey) {

    public ReminderMessage {
        if ((recipientUserId == null) == (memberId == null)) {
            throw new IllegalArgumentException(
                    "exactly one of recipientUserId and memberId is required");
        }
        if (type == null) {
            throw new IllegalArgumentException("type is required");
        }
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title is required");
        }
        if (body == null || body.isBlank()) {
            throw new IllegalArgumentException("body is required");
        }
        if (dedupeKey == null || dedupeKey.isBlank()) {
            throw new IllegalArgumentException("dedupeKey is required");
        }
    }

    /** A reminder for a user, e.g. a staff member. */
    public static ReminderMessage toUser(UUID recipientUserId, NotificationType type, String title,
            String body, String link, String dedupeKey) {
        return new ReminderMessage(recipientUserId, null, type, title, body, link, dedupeKey);
    }

    /** A reminder for a member; skipped when the member has no portal user. */
    public static ReminderMessage toMember(UUID memberId, NotificationType type, String title,
            String body, String link, String dedupeKey) {
        return new ReminderMessage(null, memberId, type, title, body, link, dedupeKey);
    }
}
