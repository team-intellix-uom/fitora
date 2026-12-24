package com.fitora.attendance.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fitora.attendance.domain.AccessReasonCode;
import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.DeniedAttempt;
import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.repository.DeniedAttemptRepository;
import com.fitora.attendance.repository.VisitRepository;
import com.fitora.attendance.support.AccessDecision;
import com.fitora.attendance.support.AttendanceCaller;
import com.fitora.attendance.support.MembershipAccessCheck;
import com.fitora.common.api.ApiException;
import com.fitora.common.api.ConflictException;
import com.fitora.common.api.NotFoundException;
import com.fitora.common.api.TenantContext;
import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberSummary;

/**
 * Check-in and check-out at the front desk (docs/api/attendance.md#endpoints).
 *
 * <p>A check-in finds the member (by card or by id), refuses a second open visit at the branch,
 * and asks for a decision: granted opens a visit, denied records a {@link DeniedAttempt}. Both are
 * normal outcomes, not errors. Archived members are refused here with {@code MEMBER_ARCHIVED};
 * everyone else is decided by {@link MembershipAccessCheck}.
 *
 * <p>Visits left open from an earlier day are closed at 23:59:59 local before each request, so
 * they never block a check-in or count as in the gym.
 */
@Service
public class CheckInService {

    public static final String MEMBER_NOT_FOUND = "MEMBER_NOT_FOUND";
    public static final String ALREADY_CHECKED_OUT = "ALREADY_CHECKED_OUT";

    private static final String ONE_OF = "Send exactly one of qrToken or memberId.";

    private final VisitRepository visits;
    private final DeniedAttemptRepository deniedAttempts;
    private final MemberApi members;
    private final MembershipAccessCheck access;
    private final AttendanceCaller caller;
    private final AttendanceTime time;
    private final TransactionTemplate transaction;

    public CheckInService(VisitRepository visits, DeniedAttemptRepository deniedAttempts,
            MemberApi members, MembershipAccessCheck access, AttendanceCaller caller,
            AttendanceTime time, PlatformTransactionManager transactionManager) {
        this.visits = visits;
        this.deniedAttempts = deniedAttempts;
        this.members = members;
        this.access = access;
        this.caller = caller;
        this.time = time;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /**
     * Checks a member in at {@code branchId}, by exactly one of {@code qrToken} (a blank token
     * counts as none) and {@code memberId}.
     *
     * @throws ApiException {@code 400 VALIDATION_FAILED} for neither or both
     * @throws NotFoundException {@code 404 MEMBER_NOT_FOUND}, also for another tenant's member
     * @throws AlreadyCheckedInException {@code 409} when the member has an open visit here
     */
    public CheckInOutcome checkIn(UUID branchId, String qrToken, UUID memberId) {
        String token = qrToken == null || qrToken.isBlank() ? null : qrToken.strip();
        if ((token == null) == (memberId == null)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, GlobalExceptionHandler.VALIDATION_FAILED,
                    "Validation failed", ONE_OF, Map.of("fieldErrors", List.of(new FieldErrorItem(
                            "qrToken", ONE_OF, GlobalExceptionHandler.INVALID))));
        }
        UUID tenantId = closeEarlierDays();
        try {
            return transaction.execute(status -> checkInOnce(tenantId, branchId, token, memberId));
        } catch (DataIntegrityViolationException e) {
            // Another desk opened a visit for the same member at the same moment; the retry
            // finds it and answers 409.
            return transaction.execute(status -> checkInOnce(tenantId, branchId, token, memberId));
        }
    }

    /**
     * Closes a visit of {@code branchId} now.
     *
     * @throws NotFoundException {@code 404 NOT_FOUND} for an unknown visit, or another branch's
     *     or tenant's
     * @throws ConflictException {@code 409 ALREADY_CHECKED_OUT}
     */
    public Visit checkOut(UUID branchId, UUID visitId) {
        UUID tenantId = closeEarlierDays();
        return transaction.execute(status -> {
            Visit visit = visits.findByIdAndTenantId(visitId, tenantId)
                    .filter(v -> v.getBranchId().equals(branchId))
                    .orElseThrow(() -> new NotFoundException("Visit not found."));
            if (!visit.isOpen()) {
                throw new ConflictException(ALREADY_CHECKED_OUT, "Already checked out",
                        "This visit is already closed.");
            }
            visit.checkOut(time.now());
            return visit;
        });
    }

    private CheckInOutcome checkInOnce(UUID tenantId, UUID branchId, String token,
            UUID memberId) {
        Optional<MemberSummary> found = token != null
                ? members.findByQrToken(token) : members.getSummary(memberId);
        MemberSummary member = found.orElseThrow(() -> new NotFoundException(MEMBER_NOT_FOUND,
                "Member not found", "No member matches this card."));
        Optional<Visit> open = visits.findOpen(tenantId, member.id(), branchId);
        if (open.isPresent()) {
            throw new AlreadyCheckedInException(open.get(), member);
        }

        Instant now = time.now();
        AccessDecision decision = member.status() == MemberApiStatus.ARCHIVED
                ? new AccessDecision(AccessReasonCode.MEMBER_ARCHIVED, null)
                : access.check(member.id(), branchId, now);
        CheckInMethod method = token != null ? CheckInMethod.QR : CheckInMethod.MANUAL;
        if (!decision.allowed()) {
            deniedAttempts.save(new DeniedAttempt(UUID.randomUUID(), branchId, member.id(),
                    member.memberNumber(), member.fullName(), decision.reasonCode(), method,
                    caller.userId(), now));
            // TODO(F6): AuditService.record(CHECK_IN_DENIED, {memberId, branchId, reasonCode}).
            return new CheckInOutcome(decision, member, null);
        }
        Visit visit = visits.saveAndFlush(new Visit(UUID.randomUUID(), branchId, member.id(),
                member.memberNumber(), member.fullName(), method, caller.userId(), now));
        return new CheckInOutcome(decision, member, visit);
    }

    /**
     * Closes the current tenant's visits left open before today, and returns the tenant. In its
     * own transaction, so a 404 or 409 of the request that follows doesn't undo it.
     */
    private UUID closeEarlierDays() {
        UUID tenantId = TenantContext.requireTenantId();
        transaction.executeWithoutResult(status ->
                visits.closeOpenBefore(tenantId, time.startOfToday(), time.zone().getId()));
        return tenantId;
    }
}
