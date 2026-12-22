package com.fitora.member.service;

import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;

/**
 * Serialises member writes that depend on other rows of the same tenant (next member number,
 * duplicate ID check) with a PostgreSQL transaction-level advisory lock. The lock is released at
 * commit or rollback and is re-entrant within one transaction.
 */
@Component
class MemberTenantLock {

    private final EntityManager entityManager;

    MemberTenantLock(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void lock(UUID tenantId) {
        entityManager.createNativeQuery(
                        "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))) AS l")
                .setParameter("key", "member:" + tenantId)
                .getSingleResult();
    }
}
