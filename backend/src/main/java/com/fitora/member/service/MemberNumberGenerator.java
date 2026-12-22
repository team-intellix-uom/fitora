package com.fitora.member.service;

import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;

/**
 * Next {@code MEM-000001}-style number per tenant, computed from the member table (no sequence
 * table). The tenant lock is held until the registering transaction commits, so two concurrent
 * registrations can't read the same max; {@code UNIQUE (tenant_id, member_seq)} is the backstop.
 * Members are never deleted, so a number is never reused.
 *
 * <p>TODO(F6): replace with {@code SequenceService} from common once merged.
 */
@Component
class MemberNumberGenerator {

    record MemberNumber(int seq, String value) {
    }

    private final EntityManager entityManager;
    private final MemberTenantLock tenantLock;

    MemberNumberGenerator(EntityManager entityManager, MemberTenantLock tenantLock) {
        this.entityManager = entityManager;
        this.tenantLock = tenantLock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    MemberNumber next(UUID tenantId) {
        tenantLock.lock(tenantId);
        Number max = (Number) entityManager.createNativeQuery(
                        "SELECT coalesce(max(member_seq), 0) FROM member WHERE tenant_id = :tenant")
                .setParameter("tenant", tenantId)
                .getSingleResult();
        int seq = max.intValue() + 1;
        return new MemberNumber(seq, "MEM-%06d".formatted(seq));
    }
}
