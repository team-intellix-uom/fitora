package com.fitora.attendance.repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.domain.VisitStatus;

import jakarta.persistence.criteria.Predicate;

/** The filters of the visit history and its export (docs/api/attendance.md). */
public final class VisitSpecifications {

    private VisitSpecifications() {
    }

    /**
     * What a list or export asks for, already resolved to instants and member ids. Only the
     * tenant and branch are required.
     *
     * @param from first instant, inclusive (start of the {@code from} day), or {@code null}
     * @param to end instant, exclusive (start of the day after {@code to}), or {@code null}
     * @param search matched case-insensitively against the member number and name copied at
     *     check-in, or {@code null}
     * @param searchMemberIds members the search also matches (e.g. by phone); empty for none
     */
    public record Criteria(UUID tenantId, UUID branchId, Instant from, Instant to, String search,
            Set<UUID> searchMemberIds, UUID memberId, CheckInMethod method, VisitStatus status) {

        public Criteria {
            Objects.requireNonNull(tenantId, "tenantId");
            Objects.requireNonNull(branchId, "branchId");
            searchMemberIds = searchMemberIds == null ? Set.of() : Set.copyOf(searchMemberIds);
        }
    }

    public static Specification<Visit> matching(Criteria c) {
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            all.add(cb.equal(root.get("tenantId"), c.tenantId()));
            all.add(cb.equal(root.get("branchId"), c.branchId()));
            if (c.from() != null) {
                all.add(cb.greaterThanOrEqualTo(root.get("checkedInAt"), c.from()));
            }
            if (c.to() != null) {
                all.add(cb.lessThan(root.get("checkedInAt"), c.to()));
            }
            if (c.memberId() != null) {
                all.add(cb.equal(root.get("memberId"), c.memberId()));
            }
            if (c.method() != null) {
                all.add(cb.equal(root.get("method"), c.method()));
            }
            if (c.status() == VisitStatus.IN) {
                all.add(cb.isNull(root.get("checkedOutAt")));
            } else if (c.status() == VisitStatus.OUT) {
                all.add(cb.isNotNull(root.get("checkedOutAt")));
            }
            if (c.search() != null) {
                String pattern = "%" + escapeLike(c.search().toLowerCase(Locale.ROOT)) + "%";
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("memberName")), pattern, '\\'));
                any.add(cb.like(cb.lower(root.get("memberNumber")), pattern, '\\'));
                if (!c.searchMemberIds().isEmpty()) {
                    any.add(root.get("memberId").in(c.searchMemberIds()));
                }
                all.add(cb.or(any.toArray(Predicate[]::new)));
            }
            return cb.and(all.toArray(Predicate[]::new));
        };
    }

    /** {@code %}, {@code _} and {@code \} match themselves. */
    static String escapeLike(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
