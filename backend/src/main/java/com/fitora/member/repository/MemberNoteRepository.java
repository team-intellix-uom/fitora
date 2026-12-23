package com.fitora.member.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import com.fitora.member.domain.MemberNote;

/** Every lookup takes the tenant and the member; never use the inherited {@code findById}. */
public interface MemberNoteRepository extends JpaRepository<MemberNote, UUID> {

    Page<MemberNote> findByTenantIdAndMemberId(UUID tenantId, UUID memberId, Pageable pageable);

    Optional<MemberNote> findByIdAndTenantIdAndMemberId(UUID id, UUID tenantId, UUID memberId);

    long countByTenantIdAndMemberIdAndPinnedTrue(UUID tenantId, UUID memberId);
}
