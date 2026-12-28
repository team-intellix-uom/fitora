package com.fitora.member.web;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import com.fitora.common.api.ApiException;
import com.fitora.common.api.PageResponse;
import com.fitora.member.domain.MemberStatus;
import com.fitora.member.service.MemberService;
import com.fitora.member.web.dto.ArchiveMemberRequest;
import com.fitora.member.web.dto.AssignTrainerRequest;
import com.fitora.member.web.dto.EmergencyContactInput;
import com.fitora.member.web.dto.EmergencyContactResponse;
import com.fitora.member.web.dto.HealthWarningInput;
import com.fitora.member.web.dto.HealthWarningResponse;
import com.fitora.member.web.dto.MemberResponse;
import com.fitora.member.web.dto.MemberSummaryResponse;
import com.fitora.member.web.dto.QrTokenResponse;
import com.fitora.member.web.dto.RegisterMemberRequest;
import com.fitora.member.web.dto.UpdateMemberRequest;

/**
 * Member records (docs/api/members.md): register, search, profile, update, emergency contacts,
 * health warnings, trainer, QR token, archive, restore and erase.
 *
 * <p>{@code X-Branch-Id} is checked against the caller's branches by auth's filter.
 *
 * <p>TODO(M2): TRAINER read-only access to assigned members (docs/api/members.md#roles); trainers
 * get 403 until then.
 */
@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST')")
@RestController
@RequestMapping("/api/v1/members")
public class MemberController {

    static final String BRANCH_HEADER = "X-Branch-Id";

    /** As on register (docs/api/members.md#field-rules). */
    static final int MAX_EMERGENCY_CONTACTS = 5;

    private final MemberService service;
    private final ListBodyValidator lists;

    public MemberController(MemberService service, ListBodyValidator lists) {
        this.service = service;
        this.lists = lists;
    }

    @PostMapping
    public ResponseEntity<MemberResponse> register(
            @RequestHeader(name = BRANCH_HEADER, required = false) UUID branchId,
            @Validated @RequestBody RegisterMemberRequest request) {
        MemberResponse created = service.register(request, requireBranch(branchId));
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @GetMapping
    public PageResponse<MemberSummaryResponse> search(
            @RequestHeader(name = BRANCH_HEADER, required = false) UUID branchId,
            @RequestParam(required = false) String search,
            @RequestParam(name = "status", required = false) List<MemberStatus> statuses,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable) {
        return service.search(requireBranch(branchId), search, statuses, pageable);
    }

    @GetMapping("/{id}")
    public MemberResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    @PutMapping("/{id}")
    public MemberResponse update(@PathVariable UUID id,
            @Validated @RequestBody UpdateMemberRequest request) {
        return service.update(id, request);
    }

    /** Replaces the list; 1 to 5 contacts. */
    @PutMapping("/{id}/emergency-contacts")
    public List<EmergencyContactResponse> replaceEmergencyContacts(@PathVariable UUID id,
            @RequestBody List<EmergencyContactInput> contacts) {
        return service.replaceEmergencyContacts(id,
                lists.validate(contacts, "emergencyContacts", 1, MAX_EMERGENCY_CONTACTS));
    }

    /** Replaces the list; may be empty. History is kept with {@code active: false}. */
    @PutMapping("/{id}/health-warnings")
    public List<HealthWarningResponse> replaceHealthWarnings(@PathVariable UUID id,
            @RequestBody List<HealthWarningInput> warnings) {
        return service.replaceHealthWarnings(id,
                lists.validate(warnings, "healthWarnings", 0, Integer.MAX_VALUE));
    }

    /** {@code trainerId: null} unassigns. */
    @PutMapping("/{id}/trainer")
    public MemberResponse assignTrainer(@PathVariable UUID id,
            @RequestBody AssignTrainerRequest request) {
        return service.assignTrainer(id, request.trainerId());
    }

    /** No body. The attendance module resolves tokens through {@code MemberApi}. */
    @PostMapping("/{id}/qr-token")
    public QrTokenResponse regenerateQrToken(@PathVariable UUID id) {
        return service.regenerateQrToken(id);
    }

    @PostMapping("/{id}/archive")
    public MemberResponse archive(@PathVariable UUID id,
            @Validated @RequestBody(required = false) ArchiveMemberRequest request) {
        return service.archive(id, request);
    }

    @PostMapping("/{id}/restore")
    public MemberResponse restore(@PathVariable UUID id) {
        return service.restore(id);
    }

    /** Clears an archived member's personal data for good. OWNER only. */
    @PreAuthorize("hasRole('OWNER')")
    @PostMapping("/{id}/erase")
    public MemberResponse erase(@PathVariable UUID id) {
        return service.erase(id);
    }

    private static UUID requireBranch(UUID branchId) {
        if (branchId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED",
                    "Branch required", "Select a branch (X-Branch-Id header) first.");
        }
        return branchId;
    }
}
