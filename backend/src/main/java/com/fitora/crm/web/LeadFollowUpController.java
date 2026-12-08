package com.fitora.crm.web;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.service.CompleteFollowUp;
import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.CrmTime;
import com.fitora.crm.service.FollowUpService;
import com.fitora.crm.service.LeadAccess;
import com.fitora.crm.service.NewFollowUp;
import com.fitora.crm.service.QueueDue;
import com.fitora.crm.support.CrmCaller;
import com.fitora.crm.support.CrmRole;
import com.fitora.crm.web.dto.CompletionResponse;
import com.fitora.crm.web.dto.FollowUpQueueItemResponse;
import com.fitora.crm.web.dto.FollowUpResponse;
import com.fitora.crm.web.dto.PageResponse;

/** Follow-ups of leads and the follow-up work queue (docs/api/crm.md#follow-ups). */
@RestController
@RequestMapping("/api/v1/leads")
public class LeadFollowUpController {

    private final FollowUpService followUps;
    private final LeadAccess access;
    private final CrmCaller caller;
    private final RequestBodies bodies;
    private final CrmTime time;

    LeadFollowUpController(FollowUpService followUps, LeadAccess access, CrmCaller caller,
            RequestBodies bodies, CrmTime time) {
        this.followUps = followUps;
        this.access = access;
        this.caller = caller;
        this.bodies = bodies;
        this.time = time;
    }

    /** The work queue: scheduled follow-ups of open leads, soonest first. */
    @GetMapping("/followups")
    public PageResponse<FollowUpQueueItemResponse> queue(
            @RequestHeader(value = LeadController.BRANCH_HEADER, required = false)
            UUID branchHeader,
            @RequestParam(required = false) QueueDue due,
            @RequestParam(required = false) String branchId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        requireStaff();
        List<UUID> scope = access.listScope(branchHeader, branchId);
        Pageable pageable = ListParams.pageable(page, size, sort, Set.of("dueAt"),
                Sort.by(Sort.Order.asc("dueAt")));
        FollowUpService.QueuePage result = followUps.queue(due == null ? QueueDue.DUE : due,
                scope, pageable);
        Map<UUID, Lead> leads = result.leads().stream()
                .collect(Collectors.toMap(Lead::getId, Function.identity()));
        Instant now = time.now();
        return PageResponse.of(result.followUps(),
                f -> FollowUpQueueItemResponse.from(f, leads.get(f.getLeadId()), now));
    }

    @GetMapping("/{id}/followups")
    public List<FollowUpResponse> list(@PathVariable UUID id) {
        requireStaff();
        Instant now = time.now();
        return followUps.list(id).stream().map(f -> FollowUpResponse.from(f, now)).toList();
    }

    @PostMapping("/{id}/followups")
    public ResponseEntity<FollowUpResponse> create(@PathVariable UUID id,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        return ResponseEntity.status(HttpStatus.CREATED).body(FollowUpResponse.from(
                followUps.create(id, bodies.read(body, NewFollowUp.class)), time.now()));
    }

    @PostMapping("/{id}/followups/{followUpId}/complete")
    public CompletionResponse complete(@PathVariable UUID id, @PathVariable UUID followUpId,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        FollowUpService.Completion done = followUps.complete(id, followUpId,
                bodies.read(body, CompleteFollowUp.class));
        Instant now = time.now();
        return new CompletionResponse(FollowUpResponse.from(done.completed(), now),
                FollowUpResponse.from(done.next(), now));
    }

    /** Changes the sent fields only; {@code notes: null} clears the notes. */
    @PatchMapping("/{id}/followups/{followUpId}")
    public FollowUpResponse reschedule(@PathVariable UUID id, @PathVariable UUID followUpId,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        return FollowUpResponse.from(
                followUps.reschedule(id, followUpId, bodies.followUpPatch(body)), time.now());
    }

    @PostMapping("/{id}/followups/{followUpId}/cancel")
    public FollowUpResponse cancel(@PathVariable UUID id, @PathVariable UUID followUpId) {
        requireStaff();
        return FollowUpResponse.from(followUps.cancel(id, followUpId), time.now());
    }

    private void requireStaff() {
        if (!caller.hasRole(CrmRole.OWNER, CrmRole.RECEPTIONIST)) {
            throw CrmRuleException.forbidden();
        }
    }
}
