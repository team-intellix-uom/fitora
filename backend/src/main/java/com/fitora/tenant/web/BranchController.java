package com.fitora.tenant.web;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.service.BranchService;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.support.CallerRole;
import com.fitora.tenant.support.CurrentCaller;
import com.fitora.tenant.web.dto.BranchRequestBody;
import com.fitora.tenant.web.dto.BranchResponse;

/**
 * Branches of the signed-in gym (docs/api/tenant.md#branches-signed-in-tenant). The gym comes
 * from the access token; no {@code X-Branch-Id} is needed (this list feeds the branch switcher).
 */
@RestController
@RequestMapping("/api/v1/branches")
public class BranchController {

    private final BranchService service;
    private final CurrentCaller caller;

    public BranchController(BranchService service, CurrentCaller caller) {
        this.service = service;
        this.caller = caller;
    }

    /** Owners get every branch, other staff only their own. */
    @GetMapping
    public List<BranchResponse> list() {
        require(CallerRole.OWNER, CallerRole.RECEPTIONIST, CallerRole.TRAINER, CallerRole.FINANCE);
        return service.listVisible(caller.branchIds()).stream().map(BranchResponse::from).toList();
    }

    @PostMapping
    public ResponseEntity<BranchResponse> create(@RequestBody(required = false) JsonNode body) {
        require(CallerRole.OWNER);
        Branch branch = service.create(BranchRequestBody.parse(body, false));
        return ResponseEntity.created(URI.create("/api/v1/branches/" + branch.getId()))
                .body(BranchResponse.from(branch));
    }

    /** Changes the sent fields only; {@code "email": null} clears the email. */
    @PatchMapping("/{id}")
    public BranchResponse update(@PathVariable UUID id,
            @RequestBody(required = false) JsonNode body) {
        require(CallerRole.OWNER);
        return BranchResponse.from(service.update(id, BranchRequestBody.parse(body, true)));
    }

    private void require(CallerRole... roles) {
        if (!caller.hasRole(roles)) {
            throw TenantRuleException.forbidden();
        }
    }
}
