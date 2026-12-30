package com.fitora.billing.service;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import com.fitora.billing.web.dto.MemberRefResponse;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/**
 * Member and branch names for a page of invoices or payments. Billing stores both as ids only, so
 * names come from {@link MemberApi} (once per member; there is no batch lookup yet) and
 * {@link BranchApi} (one call).
 */
@Component
public class BillingLookups {

    /** Shown when the member module no longer knows the member. */
    static final String UNKNOWN_MEMBER = "Unknown member";

    private static final int MIN_MEMBER_SEARCH = 2;

    private final MemberApi members;
    private final BranchApi branches;

    public BillingLookups(MemberApi members, BranchApi branches) {
        this.members = members;
        this.branches = branches;
    }

    public Lookups of(Collection<UUID> memberIds, Collection<UUID> branchIds) {
        Map<UUID, MemberRefResponse> memberRefs = new HashMap<>();
        for (UUID memberId : memberIds) {
            memberRefs.computeIfAbsent(memberId, this::memberRef);
        }
        return new Lookups(memberRefs,
                branches.findBranches(branchIds.stream().distinct().toList()));
    }

    /**
     * Members whose name or number matches {@code search}, for list searches; none below 2
     * characters, as the member module needs. Archived and erased members are not found.
     */
    public Set<UUID> memberIdsMatching(String search) {
        if (search == null || search.length() < MIN_MEMBER_SEARCH) {
            return Set.of();
        }
        return members.searchForPicker(search, MemberApi.MAX_PICKER_LIMIT).stream()
                .map(MemberPickerItem::id).collect(Collectors.toSet());
    }

    private MemberRefResponse memberRef(UUID memberId) {
        return members.getSummary(memberId)
                .map(m -> new MemberRefResponse(m.id(), m.memberNumber(), m.fullName()))
                .orElseGet(() -> new MemberRefResponse(memberId, null, UNKNOWN_MEMBER));
    }

    /** The names found. */
    public record Lookups(Map<UUID, MemberRefResponse> members,
            Map<UUID, BranchSummary> branches) {

        public MemberRefResponse member(UUID memberId) {
            return members.get(memberId);
        }

        public String branchName(UUID branchId) {
            BranchSummary branch = branches.get(branchId);
            return branch == null ? null : branch.name();
        }
    }
}
