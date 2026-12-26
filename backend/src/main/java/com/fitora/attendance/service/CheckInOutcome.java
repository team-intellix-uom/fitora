package com.fitora.attendance.service;

import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.support.AccessDecision;
import com.fitora.member.api.MemberSummary;

/**
 * The result of a check-in, granted or denied.
 *
 * @param visit the visit opened, or {@code null} when denied
 */
public record CheckInOutcome(AccessDecision decision, MemberSummary member, Visit visit) {
}
