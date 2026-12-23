package com.fitora.crm.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberSummary;

/**
 * {@code POST /leads/{id}/convert} (docs/api/crm.md#conversion-to-member): registers the lead as
 * a member through {@link MemberApi#createFromLead}, in this transaction. The lead becomes
 * {@code CONVERTED} in {@link LeadConversionListener} when the member module's
 * {@code MemberCreatedEvent} is about to commit, so member and lead commit (or roll back)
 * together.
 *
 * <p>{@code MemberApi} is looked up lazily: until the member module's implementation is merged
 * (it is on {@code feature/m2-members-backend-b}), there is no bean and conversion answers
 * {@code 503 MEMBER_MODULE_UNAVAILABLE} instead of the app failing to start.
 */
@Service
public class LeadConversionService {

    private final LeadAccess access;
    private final ObjectProvider<MemberApi> memberApi;

    public LeadConversionService(LeadAccess access, ObjectProvider<MemberApi> memberApi) {
        this.access = access;
        this.memberApi = memberApi;
    }

    /**
     * Creates the member for {@code leadId}. The lead row stays locked until commit, so a second
     * convert of the same lead waits and then gets {@code 422 LEAD_ALREADY_CONVERTED}.
     *
     * @return the new member
     * @throws CrmRuleException {@code 400 VALIDATION_FAILED} (no body), {@code 403}, {@code 404},
     *     {@code 422 LEAD_ALREADY_CONVERTED} or {@code 503 MEMBER_MODULE_UNAVAILABLE}
     * @throws com.fitora.member.api.MemberValidationException invalid member fields
     * @throws com.fitora.member.api.MemberRuleException e.g. {@code 409 ID_NUMBER_ALREADY_EXISTS}
     */
    @Transactional
    public MemberSummary convert(UUID leadId, ConvertLead input) {
        MemberApi members = memberApi.getIfAvailable();
        if (members == null) {
            throw new CrmRuleException(HttpStatus.SERVICE_UNAVAILABLE, "MEMBER_MODULE_UNAVAILABLE",
                    "Members unavailable",
                    "Members can't be registered yet: the member module is not installed.",
                    List.of(), Map.of());
        }
        Lead lead = access.lock(leadId);
        if (lead.getStatus() == LeadStatus.CONVERTED) {
            throw CrmRuleException.alreadyConverted();
        }
        if (input == null) {
            throw CrmRuleException.validation("The request body is required.", List.of());
        }
        UUID homeBranchId = input.homeBranchId() != null
                ? input.homeBranchId() : lead.getBranchId();
        if (input.homeBranchId() != null) {
            access.requireUsableBranch(homeBranchId, "homeBranchId");
        }
        // The listener marks the lead CONVERTED (and audits it) before this transaction commits.
        return members.createFromLead(input.toCommand(lead.getId(), homeBranchId));
    }
}
