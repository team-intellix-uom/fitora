package com.fitora.crm.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.crm.domain.FollowUpStatus;
import com.fitora.crm.domain.LeadFollowUp;
import com.fitora.crm.domain.LeadStatus;

/** Follow-ups of leads. Every query takes the tenant. */
public interface LeadFollowUpRepository extends JpaRepository<LeadFollowUp, UUID> {

    /** Shared filter of the work queue: scheduled follow-ups of open leads in the branches. */
    String QUEUE_WHERE = " from LeadFollowUp f, Lead l where l.id = f.leadId"
            + " and f.tenantId = :tenantId and l.tenantId = :tenantId"
            + " and f.status = com.fitora.crm.domain.FollowUpStatus.SCHEDULED"
            + " and l.status in :openStatuses"
            + " and (:allBranches = true or l.branchId in :branchIds)"
            + " and f.dueAt >= :dueFrom and f.dueAt < :dueBefore";

    Optional<LeadFollowUp> findByIdAndLeadIdAndTenantId(UUID id, UUID leadId, UUID tenantId);

    /** Scheduled first by due time, then the rest newest first. */
    @Query("select f from LeadFollowUp f where f.leadId = :leadId and f.tenantId = :tenantId"
            + " order by case when f.status = com.fitora.crm.domain.FollowUpStatus.SCHEDULED"
            + " then 0 else 1 end, f.dueAt asc, coalesce(f.completedAt, f.updatedAt) desc, f.id")
    List<LeadFollowUp> findAllOfLead(@Param("leadId") UUID leadId,
            @Param("tenantId") UUID tenantId);

    List<LeadFollowUp> findByLeadIdAndTenantIdAndStatus(UUID leadId, UUID tenantId,
            FollowUpStatus status);

    @Query("select min(f.dueAt) from LeadFollowUp f where f.leadId = :leadId"
            + " and f.tenantId = :tenantId"
            + " and f.status = com.fitora.crm.domain.FollowUpStatus.SCHEDULED")
    Instant nextDueAt(@Param("leadId") UUID leadId, @Param("tenantId") UUID tenantId);

    @Query("select max(f.completedAt) from LeadFollowUp f where f.leadId = :leadId"
            + " and f.tenantId = :tenantId"
            + " and f.status = com.fitora.crm.domain.FollowUpStatus.DONE")
    Instant lastCompletedAt(@Param("leadId") UUID leadId, @Param("tenantId") UUID tenantId);

    boolean existsByLeadIdAndTenantIdAndStatus(UUID leadId, UUID tenantId, FollowUpStatus status);

    /** Due in {@code [dueFrom, dueBefore)}, soonest first (see {@link #QUEUE_WHERE}). */
    @Query(value = "select f" + QUEUE_WHERE + " order by f.dueAt asc, f.id",
            countQuery = "select count(f)" + QUEUE_WHERE)
    Page<LeadFollowUp> findQueue(@Param("tenantId") UUID tenantId,
            @Param("openStatuses") Collection<LeadStatus> openStatuses,
            @Param("allBranches") boolean allBranches,
            @Param("branchIds") Collection<UUID> branchIds,
            @Param("dueFrom") Instant dueFrom, @Param("dueBefore") Instant dueBefore,
            Pageable pageable);

    @Query("select count(f)" + QUEUE_WHERE)
    long countQueue(@Param("tenantId") UUID tenantId,
            @Param("openStatuses") Collection<LeadStatus> openStatuses,
            @Param("allBranches") boolean allBranches,
            @Param("branchIds") Collection<UUID> branchIds,
            @Param("dueFrom") Instant dueFrom, @Param("dueBefore") Instant dueBefore);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from LeadFollowUp f where f.leadId = :leadId and f.tenantId = :tenantId")
    int deleteAllOfLead(@Param("leadId") UUID leadId, @Param("tenantId") UUID tenantId);
}
