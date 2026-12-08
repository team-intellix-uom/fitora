package com.fitora.crm.service;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.fitora.common.api.TenantContext;
import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.crm.service.CrmRuleException.FieldProblem;
import com.fitora.crm.support.CrmCaller;
import com.fitora.crm.support.CrmRole;
import com.fitora.tenant.api.BranchApi;

/**
 * Tenant and branch access of the CRM endpoints (docs/api/crm.md#conventions): a lead of another
 * tenant is {@code 404}, one outside the caller's branches {@code 403}.
 */
@Component
public class LeadAccess {

    /** {@code branchId=ALL} on a list: every branch (owners only). */
    public static final String ALL_BRANCHES = "ALL";

    private final LeadRepository leads;
    private final BranchApi branches;
    private final CrmCaller caller;

    public LeadAccess(LeadRepository leads, BranchApi branches, CrmCaller caller) {
        this.leads = leads;
        this.branches = branches;
        this.caller = caller;
    }

    UUID tenantId() {
        return TenantContext.requireTenantId();
    }

    /** A lead the caller may see. */
    Lead read(UUID leadId) {
        Lead lead = leads.findByIdAndTenantId(leadId, tenantId())
                .orElseThrow(CrmRuleException::leadNotFound);
        check(lead);
        return lead;
    }

    /** A lead the caller may see, its row locked until the transaction ends. */
    Lead lock(UUID leadId) {
        Lead lead = leads.lockByIdAndTenantId(leadId, tenantId())
                .orElseThrow(CrmRuleException::leadNotFound);
        check(lead);
        return lead;
    }

    private void check(Lead lead) {
        if (!caller.canActIn(lead.getBranchId())) {
            throw CrmRuleException.forbidden("This lead belongs to a branch you can't access.");
        }
    }

    /**
     * The {@code X-Branch-Id} branch, which the caller must be able to act in.
     *
     * @throws CrmRuleException {@code 400 BRANCH_REQUIRED} or {@code 403 FORBIDDEN}
     */
    UUID currentBranch(UUID headerBranchId) {
        if (headerBranchId == null) {
            throw CrmRuleException.branchRequired();
        }
        if (!branches.isBranchOfCurrentTenant(headerBranchId) || !caller.canActIn(headerBranchId)) {
            throw CrmRuleException.forbidden("You can't act in this branch.");
        }
        return headerBranchId;
    }

    /**
     * The branches a list covers: {@code X-Branch-Id}, or for an owner the {@code branchId}
     * parameter (a branch id, or {@code ALL} for every branch, returned as {@code null}).
     *
     * @throws CrmRuleException {@code 403} when a non-owner sends {@code branchId}; {@code 400}
     *     for a {@code branchId} that is no branch of this tenant
     */
    public List<UUID> listScope(UUID headerBranchId, String branchIdParam) {
        if (branchIdParam == null || branchIdParam.isBlank()) {
            return List.of(currentBranch(headerBranchId));
        }
        if (!caller.hasRole(CrmRole.OWNER)) {
            throw CrmRuleException.forbidden("Only an owner can look beyond the current branch.");
        }
        String value = branchIdParam.strip();
        if (ALL_BRANCHES.equals(value.toUpperCase(Locale.ROOT))) {
            return null;
        }
        UUID branchId;
        try {
            branchId = UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            throw CrmRuleException.validation(List.of(
                    new FieldProblem("branchId", CrmFieldRules.INVALID_FORMAT)));
        }
        requireBranchOfTenant(branchId, "branchId");
        return List.of(branchId);
    }

    /**
     * A branch named in a body: of this tenant ({@code 400 BRANCH_NOT_IN_TENANT} on
     * {@code field}) and one the caller may act in ({@code 403}).
     */
    void requireUsableBranch(UUID branchId, String field) {
        requireBranchOfTenant(branchId, field);
        if (!caller.canActIn(branchId)) {
            throw CrmRuleException.forbidden("You can't act in this branch.");
        }
    }

    private void requireBranchOfTenant(UUID branchId, String field) {
        if (!branches.isBranchOfCurrentTenant(branchId)) {
            throw new CrmRuleException(HttpStatus.BAD_REQUEST,
                    CrmFieldRules.BRANCH_NOT_IN_TENANT, "Unknown branch",
                    "This branch does not belong to this gym.",
                    List.of(new FieldProblem(field, CrmFieldRules.BRANCH_NOT_IN_TENANT)),
                    Map.of());
        }
    }

    UUID userId() {
        return caller.userId();
    }
}
