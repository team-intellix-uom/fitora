package com.fitora.attendance.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.domain.VisitStatus;
import com.fitora.attendance.repository.DeniedAttemptRepository;
import com.fitora.attendance.repository.VisitRepository;
import com.fitora.attendance.repository.VisitSpecifications;
import com.fitora.attendance.repository.VisitSpecifications.Criteria;
import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberPickerItem;

/**
 * The staff reads of one branch (docs/api/attendance.md): occupancy, today's visits, the history
 * and its export, and the daily summary. Visits left open from an earlier day are closed first
 * ({@link OpenVisitCloser}).
 *
 * <p>A history search matches the member number and name copied at check-in, and also members
 * the member module finds for it (e.g. by phone).
 */
@Service
public class VisitQueryService {

    public static final String EXPORT_TOO_LARGE = "EXPORT_TOO_LARGE";

    /** The export's order: newest check-in first. */
    static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("checkedInAt"), Sort.Order.asc("id"));

    private final VisitRepository visits;
    private final DeniedAttemptRepository deniedAttempts;
    private final MemberApi members;
    private final AttendanceTime time;
    private final OpenVisitCloser closer;
    private final TransactionTemplate readOnly;
    private final int exportMaxRows;

    public VisitQueryService(VisitRepository visits, DeniedAttemptRepository deniedAttempts,
            MemberApi members, AttendanceTime time, OpenVisitCloser closer,
            PlatformTransactionManager transactionManager,
            @Value("${fitora.attendance.export-max-rows:10000}") int exportMaxRows) {
        this.visits = visits;
        this.deniedAttempts = deniedAttempts;
        this.members = members;
        this.time = time;
        this.closer = closer;
        this.readOnly = new TransactionTemplate(transactionManager);
        this.readOnly.setReadOnly(true);
        this.exportMaxRows = exportMaxRows;
    }

    /** Members in the gym now at {@code branchId}. */
    public long occupancy(UUID branchId) {
        UUID tenantId = closer.closeEarlierDays();
        return read(() -> visits.countOpen(tenantId, branchId));
    }

    /** Today's visits at {@code branchId}, optionally only those still in or already out. */
    public Page<Visit> today(UUID branchId, VisitStatus status, Pageable pageable) {
        UUID tenantId = closer.closeEarlierDays();
        LocalDate today = time.today();
        Criteria criteria = new Criteria(tenantId, branchId, time.startOf(today),
                time.startOf(today.plusDays(1)), null, Set.of(), null, null, status);
        return read(() -> visits.findAll(VisitSpecifications.matching(criteria), pageable));
    }

    /**
     * The history at {@code branchId}.
     *
     * @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED} when
     *     {@code from} is after {@code to}
     */
    public Page<Visit> list(UUID branchId, VisitQuery query, Pageable pageable) {
        Criteria criteria = criteria(branchId, query);
        return read(() -> visits.findAll(VisitSpecifications.matching(criteria), pageable));
    }

    /**
     * Every visit the history would list, newest first.
     *
     * @throws BusinessRuleException {@code 422 EXPORT_TOO_LARGE} above the row cap
     */
    public List<Visit> export(UUID branchId, VisitQuery query) {
        Criteria criteria = criteria(branchId, query);
        return read(() -> {
            long rows = visits.count(VisitSpecifications.matching(criteria));
            if (rows > exportMaxRows) {
                throw new BusinessRuleException(EXPORT_TOO_LARGE, "Export too large",
                        "The export has " + rows + " rows; at most " + exportMaxRows
                                + " are allowed. Narrow the dates or filters.");
            }
            return visits.findAll(VisitSpecifications.matching(criteria), NEWEST_FIRST);
        });
    }

    /** The member's own visits at every branch ({@code /me/attendance}). */
    public Page<Visit> mine(UUID memberId, Pageable pageable) {
        UUID tenantId = closer.closeEarlierDays();
        return read(() -> visits.findByTenantIdAndMemberId(tenantId, memberId, pageable));
    }

    /** {@code date} (a business date) at {@code branchId}. */
    public DailySummary dailySummary(UUID branchId, LocalDate date) {
        UUID tenantId = closer.closeEarlierDays();
        Instant from = time.startOf(date);
        Instant to = time.startOf(date.plusDays(1));
        return read(() -> DailySummary.of(date,
                visits.findCheckedInBetween(tenantId, branchId, from, to),
                deniedAttempts.countBetween(tenantId, branchId, from, to), time.zone()));
    }

    private Criteria criteria(UUID branchId, VisitQuery query) {
        if (query.from() != null && query.to() != null && query.from().isAfter(query.to())) {
            throw AttendanceValidation.failed("to", GlobalExceptionHandler.INVALID,
                    "'to' must be on or after 'from'.");
        }
        UUID tenantId = closer.closeEarlierDays();
        return new Criteria(tenantId, branchId,
                query.from() == null ? null : time.startOf(query.from()),
                query.to() == null ? null : time.startOf(query.to().plusDays(1)),
                query.search(), searchMemberIds(query.search()), query.memberId(),
                query.method(), query.status());
    }

    /** Members the member module matches for {@code search}, e.g. by phone. */
    private Set<UUID> searchMemberIds(String search) {
        if (search == null) {
            return Set.of();
        }
        return members.searchForPicker(search, MemberApi.MAX_PICKER_LIMIT).stream()
                .map(MemberPickerItem::id)
                .collect(Collectors.toSet());
    }

    private <T> T read(Supplier<T> work) {
        return readOnly.execute(status -> work.get());
    }
}
