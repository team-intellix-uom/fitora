package com.fitora.auth.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import com.fitora.auth.domain.PlatformUser;

import jakarta.persistence.LockModeType;

public interface PlatformUserRepository extends JpaRepository<PlatformUser, UUID> {

    /** {@code email} in lower case. */
    Optional<PlatformUser> findByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from PlatformUser u where u.id = :id")
    Optional<PlatformUser> lock(UUID id);
}
