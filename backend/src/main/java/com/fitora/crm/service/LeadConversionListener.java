package com.fitora.crm.service;

import java.time.Instant;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.fitora.common.api.TenantContext;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.member.events.MemberCreatedEvent;

/**
 * Marks a lead {@code CONVERTED} when the member module registers a member from it
 * ({@code MemberCreatedEvent} with a {@code leadId}). The only code that sets {@code CONVERTED}.
 *
 * <p>Runs {@link TransactionPhase#BEFORE_COMMIT}, inside the registering transaction: the member
 * and the lead's new status commit or roll back together, and nothing happens for a registration
 * that is rolled back (docs/api/crm.md#how-it-works-backend). A lead already converted to another
 * member throws, which rolls the registration back.
 */
@Component
public class LeadConversionListener {

    private static final Logger LOG = LoggerFactory.getLogger(LeadConversionListener.class);

    private final LeadRepository leads;
    private final LeadService leadService;
    private final CrmTime time;

    public LeadConversionListener(LeadRepository leads, LeadService leadService, CrmTime time) {
        this.leads = leads;
        this.leadService = leadService;
        this.time = time;
    }

    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onMemberCreated(MemberCreatedEvent event) {
        if (event.leadId() == null) {
            return; // a desk registration
        }
        try (TenantContext.Scope ignored = TenantContext.enter(event.tenantId())) {
            Optional<Lead> found = leads.lockByIdAndTenantId(event.leadId(), event.tenantId());
            if (found.isEmpty()) {
                LOG.warn("Member {} was created from lead {}, which this gym does not have",
                        event.memberId(), event.leadId());
                return;
            }
            Lead lead = found.get();
            if (lead.getStatus() == LeadStatus.CONVERTED) {
                if (event.memberId().equals(lead.getConvertedMemberId())) {
                    return; // the same event twice
                }
                throw new IllegalStateException("Lead " + lead.getId()
                        + " is already converted to member " + lead.getConvertedMemberId());
            }
            Instant now = time.now();
            leadService.cancelScheduled(lead, now);
            lead.markConverted(event.memberId(), event.memberNumber(),
                    event.occurredAt() != null ? event.occurredAt() : now, now);
            // TODO(F6): AuditService.record(LEAD_CONVERTED, {memberId, memberNumber}).
            leads.saveAndFlush(lead);
        }
    }
}
