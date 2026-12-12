package com.fitora.crm.service;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.Pageable;

import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadSpecifications.FollowUpFilter;

/**
 * The filters of {@code GET /leads}, already checked by the controller.
 *
 * @param branchIds {@code null} means every branch of the tenant
 * @param statuses empty means the open ones
 * @param sources empty means any
 */
public record LeadQuery(List<UUID> branchIds, Set<LeadStatus> statuses, Set<LeadSource> sources,
        String search, FollowUpFilter followUp, Pageable pageable) {
}
