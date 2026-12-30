package com.fitora.billing.repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.domain.Invoice;

import jakarta.persistence.criteria.Predicate;

/** The filters of the invoice lists (docs/api/billing.md#get-invoices). Always by tenant. */
public final class InvoiceSpecifications {

    private InvoiceSpecifications() {
    }

    /**
     * What a list asks for; only the tenant is required.
     *
     * @param branchScope the only branches the caller may see (a receptionist's); {@code null}
     *     for every branch, empty for none
     * @param from first issue date, inclusive, or {@code null}
     * @param to last issue date, inclusive, or {@code null}
     * @param search matched case-insensitively against the invoice number, or {@code null}
     * @param searchMemberIds members the search also matches (by name or number); empty for none
     * @param openOnly only {@code ISSUED} and {@code PARTIALLY_PAID}
     */
    public record Criteria(UUID tenantId, UUID branchId, Set<UUID> branchScope, UUID memberId,
            InvoiceStatus status, InvoiceSource source, LocalDate from, LocalDate to,
            String search, Set<UUID> searchMemberIds, boolean openOnly) {

        public Criteria {
            Objects.requireNonNull(tenantId, "tenantId");
            branchScope = branchScope == null ? null : Set.copyOf(branchScope);
            searchMemberIds = searchMemberIds == null ? Set.of() : Set.copyOf(searchMemberIds);
        }

        /** One member's invoices, at every branch. */
        public static Criteria ofMember(UUID tenantId, UUID memberId, boolean openOnly) {
            return new Criteria(tenantId, null, null, memberId, null, null, null, null, null,
                    null, openOnly);
        }
    }

    public static Specification<Invoice> matching(Criteria c) {
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            all.add(cb.equal(root.get("tenantId"), c.tenantId()));
            if (c.branchId() != null) {
                all.add(cb.equal(root.get("branchId"), c.branchId()));
            }
            if (c.branchScope() != null) {
                all.add(c.branchScope().isEmpty() ? cb.disjunction()
                        : root.get("branchId").in(c.branchScope()));
            }
            if (c.memberId() != null) {
                all.add(cb.equal(root.get("memberId"), c.memberId()));
            }
            if (c.status() != null) {
                all.add(cb.equal(root.get("status"), c.status()));
            }
            if (c.openOnly()) {
                all.add(cb.notEqual(root.get("status"), InvoiceStatus.PAID));
            }
            if (c.source() != null) {
                all.add(cb.equal(root.get("source"), c.source()));
            }
            if (c.from() != null) {
                all.add(cb.greaterThanOrEqualTo(root.get("issueDate"), c.from()));
            }
            if (c.to() != null) {
                all.add(cb.lessThanOrEqualTo(root.get("issueDate"), c.to()));
            }
            if (c.search() != null) {
                String pattern = "%" + escapeLike(c.search().toLowerCase(Locale.ROOT)) + "%";
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("number")), pattern, '\\'));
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
