package com.fitora.member.repository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberStatus;

import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;

/** Filters for {@code GET /api/v1/members}. */
public final class MemberSpecifications {

    /** Shorter search terms are ignored (docs/api/members.md). */
    static final int MIN_SEARCH_LENGTH = 2;

    private static final char LIKE_ESCAPE = '\\';

    private MemberSpecifications() {
    }

    public static Specification<Member> inTenant(UUID tenantId) {
        return (root, query, cb) -> cb.equal(root.get("tenantId"), tenantId);
    }

    public static Specification<Member> inHomeBranch(UUID branchId) {
        return (root, query, cb) -> cb.equal(root.get("homeBranchId"), branchId);
    }

    public static Specification<Member> hasStatusIn(Collection<MemberStatus> statuses) {
        return (root, query, cb) -> root.get("status").in(statuses);
    }

    /**
     * Case-insensitive match on names, member number (with or without {@code MEM-}), phone
     * (local {@code 07…} or E.164), email and ID number. {@code null} (no filter) when the term
     * is too short.
     */
    public static Specification<Member> matches(String search) {
        if (search == null || search.strip().length() < MIN_SEARCH_LENGTH) {
            return null;
        }
        String term = search.strip().toLowerCase(Locale.ROOT);
        String numberTerm = term.startsWith("mem-") ? term.substring(4) : term;
        String compact = term.replaceAll("[\\s-]", "");
        List<String> phoneTerms = new ArrayList<>(List.of(compact));
        if (compact.matches("0\\d+")) {
            phoneTerms.add("+94" + compact.substring(1));
        }
        return (root, query, cb) -> {
            List<Predicate> any = new ArrayList<>();
            for (String field : List.of("firstName", "lastName", "preferredName", "email", "idNumber")) {
                any.add(cb.like(cb.lower(root.<String>get(field)), contains(term), LIKE_ESCAPE));
            }
            any.add(cb.like(cb.lower(root.<String>get("memberNumber")), contains(numberTerm),
                    LIKE_ESCAPE));
            Expression<String> phone = root.get("phone");
            for (String p : phoneTerms) {
                any.add(cb.like(phone, contains(p), LIKE_ESCAPE));
            }
            return cb.or(any.toArray(Predicate[]::new));
        };
    }

    private static String contains(String value) {
        String escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
