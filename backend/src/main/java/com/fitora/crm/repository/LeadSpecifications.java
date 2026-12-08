package com.fitora.crm.repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;

import jakarta.persistence.criteria.Predicate;

/** Filters of {@code GET /leads}. */
public final class LeadSpecifications {

    /** The {@code followUp} filter. */
    public enum FollowUpFilter {
        /** A scheduled follow-up is past due. */
        OVERDUE,
        /** A scheduled follow-up is due before tomorrow (overdue included). */
        DUE,
        /** No scheduled follow-up. */
        NONE
    }

    private static final char ESCAPE = '\\';
    private static final int MIN_SEARCH = 2;

    private LeadSpecifications() {
    }

    /**
     * Leads of {@code tenantId} in {@code branchIds} ({@code null}: every branch) with one of
     * {@code statuses} and {@code sources} (empty: any), matching {@code search} (shorter than 2
     * characters: ignored) and {@code followUp} (null: any).
     *
     * @param now and {@code startOfTomorrow} bound the {@code followUp} filter
     */
    public static Specification<Lead> matching(UUID tenantId, Collection<UUID> branchIds,
            Collection<LeadStatus> statuses, Collection<LeadSource> sources, String search,
            FollowUpFilter followUp, Instant now, Instant startOfTomorrow) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("tenantId"), tenantId));
            if (branchIds != null) {
                predicates.add(root.get("branchId").in(branchIds));
            }
            if (!statuses.isEmpty()) {
                predicates.add(root.get("status").in(statuses));
            }
            if (!sources.isEmpty()) {
                predicates.add(root.get("source").in(sources));
            }
            String text = search == null ? "" : search.strip().toLowerCase(Locale.ROOT);
            if (text.length() >= MIN_SEARCH) {
                String pattern = "%" + escapeLike(text) + "%";
                List<Predicate> any = new ArrayList<>(List.of(
                        cb.like(cb.lower(root.<String>get("firstName")), pattern, ESCAPE),
                        cb.like(cb.lower(root.<String>get("lastName")), pattern, ESCAPE),
                        cb.like(cb.lower(cb.concat(cb.concat(root.<String>get("firstName"), " "),
                                root.<String>get("lastName"))), pattern, ESCAPE),
                        // stored lower case
                        cb.like(root.<String>get("email"), pattern, ESCAPE)));
                String digits = phoneDigits(text);
                if (digits.length() >= MIN_SEARCH) {
                    any.add(cb.like(root.<String>get("phone"), "%" + digits + "%"));
                }
                predicates.add(cb.or(any.toArray(Predicate[]::new)));
            }
            if (followUp != null) {
                predicates.add(switch (followUp) {
                    case OVERDUE -> cb.lessThan(root.get("nextFollowUpAt"), now);
                    case DUE -> cb.lessThan(root.get("nextFollowUpAt"), startOfTomorrow);
                    case NONE -> cb.isNull(root.get("nextFollowUpAt"));
                });
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /**
     * The digits of a phone search, matched against E.164: a local number's leading 0 is dropped,
     * so {@code 0771234567} finds {@code +94771234567}.
     */
    static String phoneDigits(String search) {
        String digits = search.replaceAll("\\D", "");
        return digits.startsWith("0") ? digits.substring(1) : digits;
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
