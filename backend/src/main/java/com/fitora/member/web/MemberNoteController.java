package com.fitora.member.web;

import java.net.URI;
import java.util.UUID;

import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import com.fitora.common.api.PageResponse;
import com.fitora.member.service.MemberNoteService;
import com.fitora.member.web.dto.CreateNoteRequest;
import com.fitora.member.web.dto.MemberNoteResponse;
import com.fitora.member.web.dto.UpdateNoteRequest;

/**
 * Notes on a member (docs/api/members.md#notes--idnotes).
 *
 * <p>OWNER and RECEPTIONIST only: trainers get no notes.
 */
@PreAuthorize("hasAnyRole('OWNER', 'RECEPTIONIST')")
@RestController
@RequestMapping("/api/v1/members/{id}/notes")
public class MemberNoteController {

    private final MemberNoteService service;

    public MemberNoteController(MemberNoteService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<MemberNoteResponse> list(@PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable) {
        return service.list(id, pageable);
    }

    @PostMapping
    public ResponseEntity<MemberNoteResponse> create(@PathVariable UUID id,
            @Validated @RequestBody CreateNoteRequest request) {
        MemberNoteResponse created = service.create(id, request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{noteId}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PatchMapping("/{noteId}")
    public MemberNoteResponse update(@PathVariable UUID id, @PathVariable UUID noteId,
            @Validated @RequestBody UpdateNoteRequest request) {
        return service.update(id, noteId, request);
    }

    @DeleteMapping("/{noteId}")
    public ResponseEntity<Void> delete(@PathVariable UUID id, @PathVariable UUID noteId) {
        service.delete(id, noteId);
        return ResponseEntity.noContent().build();
    }
}
