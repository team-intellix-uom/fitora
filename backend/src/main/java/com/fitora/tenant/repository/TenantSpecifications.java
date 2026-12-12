package com.fitora.tenant.repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.data.jpa.domain.Specification;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.Tenant;

import jakarta.persistence.criteria.Predicate;

/** Filters of {@code GET /platform/tenants}. */
public final class TenantSpecifications {

    private static final char ESCAPE = '\\';

    private TenantSpecifications() {
    }

    /**
     * Gyms with this status and plan (null = any) whose name, slug or owner email contains
     * {@code search}, ignoring case (null or blank = any).
     */
    public static Specification<Tenant> matching(TenantStatus status, PlanCode plan,
            String search) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (plan != null) {
                predicates.add(cb.equal(root.get("plan"), plan));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + escapeLike(search.strip().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.<String>get("name")), pattern, ESCAPE),
                        // slug and owner email are stored lower case
                        cb.like(root.<String>get("slug"), pattern, ESCAPE),
                        cb.like(root.get("owner").<String>get("email"), pattern, ESCAPE)));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
