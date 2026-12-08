package com.fitora.crm.service;

import static com.fitora.crm.domain.CrmFieldRules.LOST_REASON_MAX;
import static com.fitora.crm.domain.CrmFieldRules.REQUIRED;
import static com.fitora.crm.domain.CrmFieldRules.TOO_LONG;

import java.time.Instant;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.domain.FollowUpStatus;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadFollowUp;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadFollowUpRepository;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.crm.repository.LeadSpecifications;

import jakarta.validation.Validator;

/**
 * Leads of the signed-in gym ({@code /api/v1/leads}): list, create, read, update, status, delete.
 * The controller checks the role; this class checks tenant, branch and the lead's rules.
 */
@Service
@Transactional
public class LeadService {

    private final LeadRepository leads;
    private final LeadFollowUpRepository followUps;
    private final LeadAccess access;
    private final FollowUpRules followUpRules;
    private final Validator validator;
    private final CrmTime time;

    public LeadService(LeadRepository leads, LeadFollowUpRepository followUps, LeadAccess access,
            FollowUpRules followUpRules, Validator validator, CrmTime time) {
        this.leads = leads;
        this.followUps = followUps;
        this.access = access;
        this.followUpRules = followUpRules;
        this.validator = validator;
        this.time = time;
    }

    @Transactional(readOnly = true)
    public Page<Lead> list(LeadQuery query) {
        Set<LeadStatus> statuses = query.statuses() == null || query.statuses().isEmpty()
                ? LeadStatus.OPEN : query.statuses();
        return leads.findAll(LeadSpecifications.matching(access.tenantId(), query.branchIds(),
                        statuses, query.sources() == null ? Set.of() : query.sources(),
                        query.search(), query.followUp(), time.now(), time.startOfTomorrow()),
                query.pageable());
    }

    @Transactional(readOnly = true)
    public Lead get(UUID leadId) {
        return access.read(leadId);
    }

    /**
     * Adds a {@code NEW} lead in {@code branchId}, or {@code X-Branch-Id} when the body names
     * none, and schedules {@code firstFollowUp} if sent.
     *
     * @throws CrmRuleException {@code 400}, {@code 403} or {@code 409 LEAD_PHONE_EXISTS}
     */
    public Lead create(NewLead input, UUID headerBranchId) {
        UUID tenantId = access.tenantId();
        UUID branchId;
        if (input.branchId() != null) {
            branchId = input.branchId();
            access.requireUsableBranch(branchId, "branchId");
        } else {
            branchId = access.currentBranch(headerBranchId);
        }
        LeadFields fields = LeadFields.of(input, branchId);
        FieldProblems problems = new FieldProblems().addAll("", validator.validate(fields));
        if (input.firstFollowUp() != null) {
            followUpRules.checkPlan(input.firstFollowUp(), "firstFollowUp.", problems);
        }
        problems.throwIfAny();
        rejectOpenPhone(tenantId, fields.phone(), null);

        Instant now = time.now();
        Lead lead = new Lead(UUID.randomUUID(), tenantId, fields.toDetails(), access.userId(),
                now);
        leads.saveAndFlush(lead);
        if (input.firstFollowUp() != null) {
            FollowUpPlan plan = input.firstFollowUp();
            followUps.save(LeadFollowUp.scheduled(tenantId, lead.getId(), plan.channel(),
                    plan.dueAt(), null, access.userId(), now));
            lead.followUpsChanged(plan.dueAt(), null, now);
        }
        // TODO(F6): AuditService.record(LEAD_CREATED).
        return leads.saveAndFlush(lead);
    }

    /**
     * Changes the sent details; absent fields are kept, {@code null} clears an optional one.
     *
     * @throws CrmRuleException {@code 400}, {@code 403}, {@code 404}, {@code 409
     *     LEAD_PHONE_EXISTS} or {@code 422 LEAD_CONVERTED}
     */
    public Lead update(UUID leadId, LeadPatch patch) {
        Lead lead = access.lock(leadId);
        if (lead.getStatus() == LeadStatus.CONVERTED) {
            throw CrmRuleException.leadConverted();
        }
        LeadFields fields = LeadFields.of(lead.details()).with(patch);
        new FieldProblems().addAll("", validator.validate(fields)).throwIfAny();
        if (!fields.branchId().equals(lead.getBranchId())) {
            access.requireUsableBranch(fields.branchId(), "branchId");
        }
        if (lead.getStatus().isOpen() && !fields.phone().equals(lead.getPhone())) {
            rejectOpenPhone(lead.getTenantId(), fields.phone(), lead.getId());
        }
        lead.update(fields.toDetails(), time.now());
        // TODO(F6): AuditService.record(LEAD_UPDATED, before/after without notes).
        return leads.saveAndFlush(lead);
    }

    /**
     * Moves a lead through the pipeline (docs/api/crm.md, status table). Setting the current
     * status again changes nothing. {@code LOST} cancels the scheduled follow-ups.
     *
     * @throws CrmRuleException {@code 400}, {@code 403}, {@code 404}, {@code 409
     *     LEAD_PHONE_EXISTS} (reopening) or {@code 422} ({@code LEAD_CONVERTED},
     *     {@code CONVERSION_REQUIRED})
     */
    public Lead changeStatus(UUID leadId, StatusChange change) {
        Lead lead = access.lock(leadId);
        FieldProblems problems = new FieldProblems();
        LeadStatus target = change.status();
        String reason = CrmFieldRules.trimToNull(change.lostReason());
        if (target == null) {
            problems.add("status", REQUIRED);
        } else if (target == LeadStatus.LOST) {
            if (reason == null) {
                problems.add("lostReason", REQUIRED);
            } else if (reason.length() > LOST_REASON_MAX) {
                problems.add("lostReason", TOO_LONG);
            }
        }
        problems.throwIfAny();

        if (lead.getStatus() == LeadStatus.CONVERTED) {
            throw CrmRuleException.leadConverted();
        }
        if (target == LeadStatus.CONVERTED) {
            throw CrmRuleException.rule("CONVERSION_REQUIRED", "Use conversion",
                    "A lead becomes CONVERTED only by converting it to a member.");
        }
        if (target == lead.getStatus()) {
            return lead;
        }
        Instant now = time.now();
        if (!lead.getStatus().isOpen() && target.isOpen()) {
            rejectOpenPhone(lead.getTenantId(), lead.getPhone(), lead.getId());
        }
        if (target == LeadStatus.LOST) {
            cancelScheduled(lead, now);
        }
        lead.moveTo(target, reason, now);
        // TODO(F6): AuditService.record(LEAD_STATUS_CHANGED, {from, to, lostReason}).
        return leads.saveAndFlush(lead);
    }

    /**
     * Deletes a lead and (by cascade) its follow-ups.
     *
     * @throws CrmRuleException {@code 403}, {@code 404} or {@code 422 LEAD_CONVERTED}
     */
    public void delete(UUID leadId) {
        Lead lead = access.lock(leadId);
        if (lead.getStatus() == LeadStatus.CONVERTED) {
            throw CrmRuleException.leadConverted();
        }
        // TODO(F6): AuditService.record(LEAD_DELETED) without name and phone.
        leads.delete(lead);
        leads.flush();
    }

    /** Cancels a lead's scheduled follow-ups (LOST, CONVERTED). */
    void cancelScheduled(Lead lead, Instant now) {
        for (LeadFollowUp f : followUps.findByLeadIdAndTenantIdAndStatus(lead.getId(),
                lead.getTenantId(), FollowUpStatus.SCHEDULED)) {
            f.cancel(now);
        }
        followUps.flush();
    }

    /** {@code 409 LEAD_PHONE_EXISTS} when another open lead has {@code phone}. */
    private void rejectOpenPhone(UUID tenantId, String phone, UUID excludedId) {
        leads.findByTenantIdAndPhoneAndStatusIn(tenantId, phone, LeadStatus.OPEN).stream()
                .filter(other -> !Objects.equals(other.getId(), excludedId))
                .findFirst()
                .ifPresent(other -> {
                    throw CrmRuleException.phoneExists(other.getId());
                });
    }
}
