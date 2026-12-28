package com.fitora.crm.service;

import static com.fitora.crm.domain.CrmFieldRules.REQUIRED;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.crm.domain.CrmFieldRules;
import com.fitora.crm.domain.FollowUpChannel;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadFollowUp;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadFollowUpRepository;
import com.fitora.crm.repository.LeadRepository;

/**
 * Follow-ups of leads (docs/api/crm.md#follow-ups). Every write locks the lead and then keeps its
 * {@code nextFollowUpAt} and {@code lastContactedAt} in step; the first contact of a {@code NEW}
 * lead moves it to {@code CONTACTED}. Writes need an open lead.
 */
@Service
@Transactional
public class FollowUpService {

    /** Bounds of the queue's due range that PostgreSQL can store. */
    private static final Instant FAR_PAST = Instant.EPOCH;
    private static final Instant FAR_FUTURE = Instant.parse("9999-12-31T00:00:00Z");

    private final LeadRepository leads;
    private final LeadFollowUpRepository followUps;
    private final LeadAccess access;
    private final FollowUpRules rules;
    private final CrmTime time;

    public FollowUpService(LeadRepository leads, LeadFollowUpRepository followUps,
            LeadAccess access, FollowUpRules rules, CrmTime time) {
        this.leads = leads;
        this.followUps = followUps;
        this.access = access;
        this.rules = rules;
        this.time = time;
    }

    /** A completed follow-up and the one scheduled after it ({@code null} when none). */
    public record Completion(LeadFollowUp completed, LeadFollowUp next) {
    }

    /** A page of the work queue with the leads its rows belong to. */
    public record QueuePage(Page<LeadFollowUp> followUps, List<Lead> leads) {
    }

    @Transactional(readOnly = true)
    public List<LeadFollowUp> list(UUID leadId) {
        Lead lead = access.read(leadId);
        return followUps.findAllOfLead(lead.getId(), lead.getTenantId());
    }

    /**
     * Schedules a follow-up or logs a contact that just happened.
     *
     * @throws CrmRuleException {@code 400}, {@code 403}, {@code 404} or {@code 422 LEAD_CLOSED}
     */
    public LeadFollowUp create(UUID leadId, NewFollowUp input) {
        Lead lead = openLead(leadId);
        FieldProblems problems = new FieldProblems();
        if (input.action() == null) {
            problems.add("action", REQUIRED);
        }
        if (input.channel() == null) {
            problems.add("channel", REQUIRED);
        }
        if (input.action() == FollowUpAction.SCHEDULE) {
            rules.checkDueAt(input.dueAt(), "dueAt", problems);
        } else if (input.action() == FollowUpAction.LOG) {
            if (input.outcome() == null) {
                problems.add("outcome", REQUIRED);
            }
            rules.checkCompletedAt(input.completedAt(), "completedAt", problems);
        }
        String notes = CrmFieldRules.trimToNull(input.notes());
        rules.checkNotes(notes, "notes", problems);
        problems.throwIfAny();

        Instant now = time.now();
        LeadFollowUp followUp = input.action() == FollowUpAction.SCHEDULE
                ? LeadFollowUp.scheduled(lead.getTenantId(), lead.getId(), input.channel(),
                        input.dueAt(), notes, access.userId(), now)
                : LeadFollowUp.logged(lead.getTenantId(), lead.getId(), input.channel(),
                        input.outcome(),
                        input.completedAt() != null ? input.completedAt() : now, notes,
                        access.userId(), now);
        followUps.save(followUp);
        refresh(lead, input.action() == FollowUpAction.LOG, now);
        return followUp;
    }

    /**
     * Marks a scheduled follow-up done and optionally schedules the next one.
     *
     * @throws CrmRuleException {@code 400}, {@code 403}, {@code 404} or {@code 422}
     *     ({@code LEAD_CLOSED}, {@code FOLLOWUP_NOT_SCHEDULED})
     */
    public Completion complete(UUID leadId, UUID followUpId, CompleteFollowUp input) {
        Lead lead = openLead(leadId);
        LeadFollowUp followUp = scheduledFollowUp(lead, followUpId);
        FieldProblems problems = new FieldProblems();
        if (input.outcome() == null) {
            problems.add("outcome", REQUIRED);
        }
        rules.checkCompletedAt(input.completedAt(), "completedAt", problems);
        String notes = CrmFieldRules.trimToNull(input.notes());
        rules.checkNotes(notes, "notes", problems);
        if (input.next() != null) {
            rules.checkPlan(input.next(), "next.", problems);
        }
        problems.throwIfAny();

        Instant now = time.now();
        followUp.complete(input.outcome(),
                notes, input.completedAt() != null ? input.completedAt() : now,
                access.userId(), now);
        LeadFollowUp next = null;
        if (input.next() != null) {
            next = followUps.save(LeadFollowUp.scheduled(lead.getTenantId(), lead.getId(),
                    input.next().channel(), input.next().dueAt(), null, access.userId(), now));
        }
        refresh(lead, true, now);
        return new Completion(followUp, next);
    }

    /**
     * Changes the sent fields of a scheduled follow-up; {@code notes: null} clears the notes.
     *
     * @throws CrmRuleException as {@link #complete}
     */
    public LeadFollowUp reschedule(UUID leadId, UUID followUpId, FollowUpPatch patch) {
        Lead lead = openLead(leadId);
        LeadFollowUp followUp = scheduledFollowUp(lead, followUpId);
        FollowUpChannel channel = patch.channel().orElse(followUp.getChannel());
        Instant dueAt = patch.dueAt().orElse(followUp.getDueAt());
        String notes = CrmFieldRules.trimToNull(patch.notes().orElse(followUp.getNotes()));
        FieldProblems problems = new FieldProblems();
        if (channel == null) {
            problems.add("channel", REQUIRED);
        }
        if (patch.dueAt().present()) {
            rules.checkDueAt(dueAt, "dueAt", problems);
        }
        rules.checkNotes(notes, "notes", problems);
        problems.throwIfAny();

        Instant now = time.now();
        followUp.reschedule(channel, dueAt, notes, now);
        refresh(lead, false, now);
        return followUp;
    }

    /** @throws CrmRuleException as {@link #complete} */
    public LeadFollowUp cancel(UUID leadId, UUID followUpId) {
        Lead lead = openLead(leadId);
        LeadFollowUp followUp = scheduledFollowUp(lead, followUpId);
        Instant now = time.now();
        followUp.cancel(now);
        refresh(lead, false, now);
        return followUp;
    }

    /**
     * Scheduled follow-ups of open leads in {@code branchIds} ({@code null}: every branch), due as
     * {@code due} says, soonest first.
     */
    @Transactional(readOnly = true)
    public QueuePage queue(QueueDue due, List<UUID> branchIds, Pageable pageable) {
        UUID tenantId = access.tenantId();
        Instant now = time.now();
        Instant from = due == QueueDue.UPCOMING ? now : FAR_PAST;
        Instant before = switch (due) {
            case OVERDUE -> now;
            case DUE -> time.startOfTomorrow();
            case UPCOMING -> FAR_FUTURE;
        };
        boolean all = branchIds == null;
        Page<LeadFollowUp> page = followUps.findQueue(tenantId, LeadStatus.OPEN, all,
                all ? List.of(tenantId) : branchIds, from, before,
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()));
        List<UUID> leadIds = page.getContent().stream().map(LeadFollowUp::getLeadId).distinct()
                .toList();
        return new QueuePage(page, leads.findAllById(leadIds));
    }

    /** The lead, locked, if the caller may see it and it is open. */
    private Lead openLead(UUID leadId) {
        Lead lead = access.lock(leadId);
        if (!lead.getStatus().isOpen()) {
            throw CrmRuleException.rule("LEAD_CLOSED", "Lead closed",
                    "Follow-ups can only change while the lead is open.");
        }
        return lead;
    }

    private LeadFollowUp scheduledFollowUp(Lead lead, UUID followUpId) {
        LeadFollowUp followUp = followUps.findByIdAndLeadIdAndTenantId(followUpId, lead.getId(),
                        lead.getTenantId())
                .orElseThrow(CrmRuleException::followUpNotFound);
        if (!followUp.isScheduled()) {
            throw CrmRuleException.rule("FOLLOWUP_NOT_SCHEDULED", "Not scheduled",
                    "Only a scheduled follow-up can be completed, rescheduled or cancelled.");
        }
        return followUp;
    }

    /**
     * Recomputes the lead's follow-up summary; {@code contacted} moves a {@code NEW} lead to
     * {@code CONTACTED}.
     */
    private void refresh(Lead lead, boolean contacted, Instant now) {
        followUps.flush();
        lead.followUpsChanged(followUps.nextDueAt(lead.getId(), lead.getTenantId()),
                followUps.lastCompletedAt(lead.getId(), lead.getTenantId()), now);
        if (contacted && lead.getStatus() == LeadStatus.NEW) {
            lead.moveTo(LeadStatus.CONTACTED, null, now);
            // TODO(F6): AuditService.record(LEAD_STATUS_CHANGED, {from: NEW, to: CONTACTED}).
        }
        leads.saveAndFlush(lead);
    }
}
