package com.fitora.member.events;

import java.time.Instant;
import java.util.UUID;

/**
 * A member was registered, at the desk ({@code POST /api/v1/members}) or from a CRM lead
 * ({@code MemberApi.createFromLead}). Published as a Spring application event inside the
 * registering transaction.
 *
 * <p>Listen with {@code @TransactionalEventListener} (default phase {@code AFTER_COMMIT}), so
 * nothing happens for a registration that is rolled back. Look the member up with
 * {@code MemberApi.getSummary(memberId)} for more than this event carries.
 *
 * @param leadId the converted CRM lead, or {@code null} for a desk registration
 * @param occurredAt when the member was created ({@code createdAt})
 */
public record MemberCreatedEvent(
        UUID memberId,
        UUID tenantId,
        String memberNumber,
        UUID homeBranchId,
        UUID leadId,
        Instant occurredAt) {
}
