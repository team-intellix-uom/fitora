package com.fitora.notification.api;

import java.util.UUID;

/**
 * One in-app notification for one user, sent with {@link NotificationApi#notify(NotifyCommand)}.
 * The tenant is the current one ({@code TenantContext}).
 *
 * @param recipientUserId the user who receives it; required
 * @param type what it is about; required
 * @param title short headline, e.g. "Membership renewal due"; required, not blank
 * @param body one or two sentences; required, not blank
 * @param link relative app path the notification opens, e.g. {@code /me/membership}, or
 *     {@code null}
 * @param dedupeKey {@code null}, or a non-blank key such as
 *     {@code membership-expiry:{membershipId}:7}; a notification with the same key for the same
 *     recipient in the same tenant is delivered only once, so sending again is harmless
 */
public record NotifyCommand(UUID recipientUserId, NotificationType type, String title, String body,
        String link, String dedupeKey) {

    public NotifyCommand {
        if (recipientUserId == null) {
            throw new IllegalArgumentException("recipientUserId is required");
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
        if (dedupeKey != null && dedupeKey.isBlank()) {
            throw new IllegalArgumentException("dedupeKey must be null or not blank");
        }
    }
}
