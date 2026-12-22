package com.fitora.notification.api;

/**
 * What a notification is about. Each reminder rule in docs/contracts.md ("Reminder rules") has its
 * own type; anything else uses {@link #GENERAL}.
 */
public enum NotificationType {

    /** A scheduled follow-up of an open lead is due (CRM, Member 1). */
    LEAD_FOLLOW_UP_DUE,

    /** A membership expires in 7, 3 or 1 days (membership, Member 3). */
    MEMBERSHIP_EXPIRING,

    /** A PT session starts in the next 24 hours (training, Member 3). */
    PT_SESSION_UPCOMING,

    /** An invoice is due or overdue (billing, Member 4). */
    PAYMENT_DUE,

    /** A booked class starts in the next 24 hours (classes, Member 4). */
    CLASS_UPCOMING,

    /** A waitlisted booking got a place (classes, Member 4). */
    WAITLIST_PROMOTED,

    /** A booked class was cancelled (classes, Member 4). */
    CLASS_CANCELLED,

    /** A member's request was approved or rejected (portal, Member 5). */
    REQUEST_OUTCOME,

    /** Anything not covered above. */
    GENERAL
}
