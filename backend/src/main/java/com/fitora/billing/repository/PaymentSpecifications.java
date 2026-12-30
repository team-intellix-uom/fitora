package com.fitora.billing.repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.billing.api.PaymentMethod;
import com.fitora.billing.domain.Payment;

import jakarta.persistence.criteria.Predicate;

/** The filters of {@code GET /payments} (docs/api/billing.md#get-payments). Always by tenant. */
public final class PaymentSpecifications {

    private PaymentSpecifications() {
    }

    /**
     * What a list asks for; only the tenant is required.
     *
     * @param from first instant, inclusive (start of the {@code from} business day), or null
     * @param to end instant, exclusive (start of the day after {@code to}), or null
     * @param search matched case-insensitively against the receipt number and reference, or null
     * @param searchMemberIds members the search also matches (by name or number); empty for none
     */
    public record Criteria(UUID tenantId, UUID branchId, UUID memberId, PaymentMethod method,
            Instant from, Instant to, String search, Set<UUID> searchMemberIds) {

        public Criteria {
            Objects.requireNonNull(tenantId, "tenantId");
            searchMemberIds = searchMemberIds == null ? Set.of() : Set.copyOf(searchMemberIds);
        }
    }

    public static Specification<Payment> matching(Criteria c) {
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            all.add(cb.equal(root.get("tenantId"), c.tenantId()));
            if (c.branchId() != null) {
                all.add(cb.equal(root.get("branchId"), c.branchId()));
            }
            if (c.memberId() != null) {
                all.add(cb.equal(root.get("memberId"), c.memberId()));
            }
            if (c.method() != null) {
                all.add(cb.equal(root.get("method"), c.method()));
            }
            if (c.from() != null) {
                all.add(cb.greaterThanOrEqualTo(root.get("paidAt"), c.from()));
            }
            if (c.to() != null) {
                all.add(cb.lessThan(root.get("paidAt"), c.to()));
            }
            if (c.search() != null) {
                String pattern = "%" + escapeLike(c.search().toLowerCase(Locale.ROOT)) + "%";
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("number")), pattern, '\\'));
                any.add(cb.like(cb.lower(root.get("reference")), pattern, '\\'));
                if (!c.searchMemberIds().isEmpty()) {
                    any.add(root.get("memberId").in(c.searchMemberIds()));
                }
                all.add(cb.or(any.toArray(Predicate[]::new)));
            }
            return cb.and(all.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
