package com.fitora.attendance.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.fitora.attendance.domain.DeniedAttempt;

/** Refused check-ins. Queries take the tenant, as in {@link VisitRepository}. */
public interface DeniedAttemptRepository extends JpaRepository<DeniedAttempt, UUID> {
}
