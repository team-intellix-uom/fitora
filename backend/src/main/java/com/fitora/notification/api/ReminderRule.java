package com.fitora.notification.api;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * Implemented by every module that has reminders (docs/contracts.md, "Reminder rules"). Register
 * the implementation as a Spring bean in your own module; notification finds all rules, calls
 * {@link #due} once a day for each tenant with the tenant bound ({@code TenantContext}), and
 * delivers the returned messages through {@link NotificationApi}.
 *
 * <p>{@link #due} only reads: it must not change data, and it returns an empty list when nothing is
 * due. A rule may run more than once on the same day; each message's {@code dedupeKey} makes sure
 * a reminder reaches its recipient only once.
 */
public interface ReminderRule {

    /** Stable, unique name of the rule, e.g. {@code membership.expiry}; used in logs. */
    String key();

    /**
     * The reminders due on {@code today}.
     *
     * @param today the business date in {@code zone}
     * @param zone the tenant's time zone (default Asia/Colombo), for rules such as "in the next
     *     24 hours"
     */
    List<ReminderMessage> due(LocalDate today, ZoneId zone);
}
