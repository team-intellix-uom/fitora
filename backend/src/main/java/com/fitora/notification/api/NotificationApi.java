package com.fitora.notification.api;

import java.util.UUID;

/**
 * Delivers in-app notifications (docs/contracts.md, "Cross-module extension points"). Inject the
 * single bean and call it with the tenant bound ({@code TenantContext}).
 *
 * <p>Scheduled reminders (expiry, sessions, payments) are not sent from here by the caller:
 * implement {@link ReminderRule} instead. Use this interface for notifications caused by an action,
 * such as a waitlist promotion, a cancelled class or a request outcome. Call it after the action has
 * committed, e.g. from a {@code @TransactionalEventListener}, so nothing is sent for a rolled-back
 * change.
 *
 * <p>Give a {@code dedupeKey} whenever the same call could run twice (retries, repeated events): a
 * notification with the same key for the same recipient in the same tenant is delivered only once.
 */
public interface NotificationApi {

    /** Sends one notification to one user. */
    void notify(NotifyCommand command);

    /**
     * Sends one notification to the portal user of a member. Does nothing, without an error, when
     * the member has no portal user. Arguments follow the rules of {@link NotifyCommand}:
     * {@code memberId}, {@code type}, {@code title} and {@code body} are required; {@code link}
     * and {@code dedupeKey} may be {@code null}.
     */
    void notifyMember(UUID memberId, NotificationType type, String title, String body, String link,
            String dedupeKey);
}
