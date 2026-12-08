package com.fitora.crm.web;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.service.CrmTime;
import com.fitora.crm.web.dto.LeadResponse;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/** Builds {@link LeadResponse}s with their branch names (one lookup per list). */
@Component
class LeadResponses {

    private final BranchApi branches;
    private final CrmTime time;

    LeadResponses(BranchApi branches, CrmTime time) {
        this.branches = branches;
        this.time = time;
    }

    LeadResponse one(Lead lead) {
        return all(List.of(lead)).get(0);
    }

    List<LeadResponse> all(Collection<Lead> leads) {
        Map<UUID, BranchSummary> names = branches.findBranches(
                leads.stream().map(Lead::getBranchId).toList());
        Instant now = time.now();
        return leads.stream()
                .map(l -> {
                    BranchSummary branch = names.get(l.getBranchId());
                    return LeadResponse.from(l, branch == null ? null : branch.name(), now);
                })
                .toList();
    }
}
