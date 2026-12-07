package com.fitora.member.repository;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.fitora.member.domain.IdType;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberStatus;

/** Every lookup takes the tenant id; never use the inherited {@code findById}. */
public interface MemberRepository extends JpaRepository<Member, UUID>, JpaSpecificationExecutor<Member> {

    Optional<Member> findByIdAndTenantId(UUID id, UUID tenantId);

    /** QR tokens are unique across tenants ({@code uq_member_qr_token}). */
    boolean existsByQrToken(String qrToken);

    Optional<Member> findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNot(
            UUID tenantId, IdType idType, String idNumber, MemberStatus status);

    Optional<Member> findFirstByTenantIdAndIdTypeAndIdNumberAndStatusNotAndIdNot(
            UUID tenantId, IdType idType, String idNumber, MemberStatus status, UUID excludedId);
}
