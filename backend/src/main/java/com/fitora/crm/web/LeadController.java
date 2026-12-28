package com.fitora.crm.web;

import java.net.URI;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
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
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadSpecifications.FollowUpFilter;
import com.fitora.crm.service.ConvertLead;
import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.LeadAccess;
import com.fitora.crm.service.LeadConversionService;
import com.fitora.crm.service.LeadQuery;
import com.fitora.crm.service.LeadService;
import com.fitora.crm.service.NewLead;
import com.fitora.crm.service.StatusChange;
import com.fitora.crm.support.CrmCaller;
import com.fitora.crm.support.CrmRole;
import com.fitora.crm.web.dto.ConversionResponse;
import com.fitora.crm.web.dto.LeadResponse;
import com.fitora.crm.web.dto.PageResponse;
import com.fitora.member.api.MemberSummary;

/**
 * Leads of the signed-in gym (docs/api/crm.md#leads) for {@code OWNER} and
 * {@code RECEPTIONIST}; deleting is for owners only. The gym comes from the access token; the
 * branch from {@code X-Branch-Id}.
 */
@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {

    static final String BRANCH_HEADER = "X-Branch-Id";
    private static final Set<String> SORTABLE =
            Set.of("createdAt", "nextFollowUpAt", "firstName", "statusChangedAt");

    private final LeadService leads;
    private final LeadConversionService conversion;
    private final LeadAccess access;
    private final CrmCaller caller;
    private final RequestBodies bodies;
    private final LeadResponses responses;

    LeadController(LeadService leads, LeadConversionService conversion, LeadAccess access,
            CrmCaller caller, RequestBodies bodies, LeadResponses responses) {
        this.leads = leads;
        this.conversion = conversion;
        this.access = access;
        this.caller = caller;
        this.bodies = bodies;
        this.responses = responses;
    }

    @GetMapping
    public PageResponse<LeadResponse> list(
            @RequestHeader(value = BRANCH_HEADER, required = false) UUID branchHeader,
            @RequestParam(required = false) List<LeadStatus> status,
            @RequestParam(required = false) List<LeadSource> source,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) FollowUpFilter followUp,
            @RequestParam(required = false) String branchId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        requireStaff();
        LeadQuery query = new LeadQuery(access.listScope(branchHeader, branchId),
                status == null || status.isEmpty() ? Set.of() : EnumSet.copyOf(status),
                source == null || source.isEmpty() ? Set.of() : EnumSet.copyOf(source),
                search, followUp,
                ListParams.pageable(page, size, sort, SORTABLE, Sort.by(Sort.Order.desc("createdAt"))));
        Page<Lead> result = leads.list(query);
        List<LeadResponse> content = responses.all(result.getContent());
        return new PageResponse<>(content, result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages());
    }

    @PostMapping
    public ResponseEntity<LeadResponse> create(
            @RequestHeader(value = BRANCH_HEADER, required = false) UUID branchHeader,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        Lead lead = leads.create(bodies.read(body, NewLead.class), branchHeader);
        return ResponseEntity.created(URI.create("/api/v1/leads/" + lead.getId()))
                .body(responses.one(lead));
    }

    @GetMapping("/{id}")
    public LeadResponse get(@PathVariable UUID id) {
        requireStaff();
        return responses.one(leads.get(id));
    }

    /** Changes the sent fields only; {@code null} clears an optional field. */
    @PatchMapping("/{id}")
    public LeadResponse update(@PathVariable UUID id,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        return responses.one(leads.update(id, bodies.leadPatch(body)));
    }

    @PatchMapping("/{id}/status")
    public LeadResponse changeStatus(@PathVariable UUID id,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        return responses.one(leads.changeStatus(id, bodies.read(body, StatusChange.class)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        require(CrmRole.OWNER);
        leads.delete(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * Registers the lead as a member. The lead is read again after the conversion has committed,
     * when the listener has marked it {@code CONVERTED}.
     */
    @PostMapping("/{id}/convert")
    public ConversionResponse convert(@PathVariable UUID id,
            @RequestBody(required = false) JsonNode body) {
        requireStaff();
        MemberSummary member = conversion.convert(id, bodies.read(body, ConvertLead.class));
        return new ConversionResponse(responses.one(leads.get(id)),
                new ConversionResponse.MemberRef(member.id(), member.memberNumber(),
                        member.fullName()));
    }

    private void requireStaff() {
        require(CrmRole.OWNER, CrmRole.RECEPTIONIST);
    }

    private void require(CrmRole... roles) {
        if (!caller.hasRole(roles)) {
            throw CrmRuleException.forbidden();
        }
    }
}
