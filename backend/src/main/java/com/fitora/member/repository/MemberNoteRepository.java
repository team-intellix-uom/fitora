package com.fitora.member.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.member.domain.MemberNote;

/** Every lookup takes the tenant and the member; never use the inherited {@code findById}. */
public interface MemberNoteRepository extends JpaRepository<MemberNote, UUID> {

    Page<MemberNote> findByTenantIdAndMemberId(UUID tenantId, UUID memberId, Pageable pageable);

    Optional<MemberNote> findByIdAndTenantIdAndMemberId(UUID id, UUID tenantId, UUID memberId);

    long countByTenantIdAndMemberIdAndPinnedTrue(UUID tenantId, UUID memberId);

    /** All notes of a member, when its personal data is erased. */
    @Modifying
    @Query("delete from MemberNote n where n.tenantId = :tenantId and n.memberId = :memberId")
    void deleteAllOfMember(@Param("tenantId") UUID tenantId, @Param("memberId") UUID memberId);
}
