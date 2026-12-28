package com.fitora.member.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.member.domain.IdType;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberStatus;

import jakarta.persistence.LockModeType;

/** Every lookup takes the tenant id; never use the inherited {@code findById}. */
public interface MemberRepository extends JpaRepository<Member, UUID>, JpaSpecificationExecutor<Member> {

    Optional<Member> findByIdAndTenantId(UUID id, UUID tenantId);

    /**
     * As {@link #findByIdAndTenantId}, locking the member row until the transaction ends, so
     * concurrent writes to the member's children (e.g. the note pin limit) are serialised.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Member m where m.id = :id and m.tenantId = :tenantId")
    Optional<Member> findForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);

    /** QR tokens are unique across tenants ({@code uq_member_qr_token}). */
    boolean existsByQrToken(String qrToken);

    Optional<Member> findByQrTokenAndTenantId(String qrToken, UUID tenantId);

    List<Member> findByTenantIdAndAssignedTrainerIdAndStatusNotOrderByMemberSeqAsc(
            UUID tenantId, UUID trainerId, MemberStatus status);

    Optional<Member> findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNot(
            UUID tenantId, IdType idType, String idNumber, MemberStatus status);

    Optional<Member> findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNotAndIdNot(
            UUID tenantId, IdType idType, String idNumber, MemberStatus status, UUID excludedId);
}
