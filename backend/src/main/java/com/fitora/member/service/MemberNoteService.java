package com.fitora.member.service;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.member.api.MemberNotFoundException;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.MemberNote;
import com.fitora.member.repository.MemberNoteRepository;
import com.fitora.member.repository.MemberRepository;
import com.fitora.member.support.MemberCurrentStaff;
import com.fitora.member.support.MemberTenantProvider;
import com.fitora.member.support.PageResponse;
import com.fitora.member.web.dto.CreateNoteRequest;
import com.fitora.member.web.dto.MemberNoteResponse;
import com.fitora.member.web.dto.UpdateNoteRequest;

/**
 * Staff notes on a member (docs/api/members.md#notes--idnotes). Pinned notes come first, then
 * the newest; at most {@link MemberNote#PIN_LIMIT} are pinned. Every write locks the member row,
 * so two requests can't both pin the fifth note.
 */
@Service
public class MemberNoteService {

    /** Pinned first, then newest first; the id keeps paging stable. */
    private static final Sort LIST_ORDER = Sort.by(
            Sort.Order.desc("pinned"), Sort.Order.desc("createdAt"), Sort.Order.asc("id"));

    private final MemberRepository members;
    private final MemberNoteRepository notes;
    private final MemberTenantProvider tenants;
    private final MemberCurrentStaff currentStaff;
    private final Clock clock;

    public MemberNoteService(MemberRepository members, MemberNoteRepository notes,
            MemberTenantProvider tenants, MemberCurrentStaff currentStaff, Clock clock) {
        this.members = members;
        this.notes = notes;
        this.tenants = tenants;
        this.currentStaff = currentStaff;
        this.clock = clock;
    }

    /** Also for archived members. Any {@code sort} in the request is ignored. */
    @Transactional(readOnly = true)
    public PageResponse<MemberNoteResponse> list(UUID memberId, Pageable pageable) {
        UUID tenantId = tenants.currentTenantId();
        members.findByIdAndTenantId(memberId, tenantId).orElseThrow(MemberNotFoundException::new);
        int size = Math.min(Math.max(pageable.getPageSize(), 1), MemberService.MAX_PAGE_SIZE);
        return PageResponse.of(notes.findByTenantIdAndMemberId(tenantId, memberId,
                PageRequest.of(pageable.getPageNumber(), size, LIST_ORDER)), MemberNoteService::toResponse);
    }

    @Transactional
    public MemberNoteResponse create(UUID memberId, CreateNoteRequest request) {
        Member member = lockWritable(memberId);
        boolean pinned = Boolean.TRUE.equals(request.pinned());
        if (pinned) {
            requirePinRoom(member);
        }
        // TODO(F5): author from CurrentUser.
        MemberNote note = new MemberNote(member, request.body(), pinned, currentStaff.userId(),
                currentStaff.fullName(), now());
        return toResponse(notes.saveAndFlush(note));
    }

    /** Changes the fields that are sent; pinning an already pinned note is not a new pin. */
    @Transactional
    public MemberNoteResponse update(UUID memberId, UUID noteId, UpdateNoteRequest request) {
        Member member = lockWritable(memberId);
        MemberNote note = findNote(member, noteId);
        Instant now = now();
        if (request.pinned() != null) {
            if (request.pinned() && !note.isPinned()) {
                requirePinRoom(member);
            }
            note.changePinned(request.pinned(), now);
        }
        if (request.body() != null) {
            note.changeBody(request.body(), now);
        }
        return toResponse(notes.saveAndFlush(note));
    }

    @Transactional
    public void delete(UUID memberId, UUID noteId) {
        Member member = lockWritable(memberId);
        notes.delete(findNote(member, noteId));
    }

    private Member lockWritable(UUID memberId) {
        Member member = members.findForUpdate(memberId, tenants.currentTenantId())
                .orElseThrow(MemberNotFoundException::new);
        MemberService.requireNotArchived(member);
        return member;
    }

    private MemberNote findNote(Member member, UUID noteId) {
        return notes.findByIdAndTenantIdAndMemberId(noteId, member.getTenantId(), member.getId())
                .orElseThrow(() -> new MemberRuleException(HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND",
                        "Note not found", "No such note on this member."));
    }

    private void requirePinRoom(Member member) {
        if (notes.countByTenantIdAndMemberIdAndPinnedTrue(member.getTenantId(), member.getId())
                >= MemberNote.PIN_LIMIT) {
            throw new MemberRuleException(HttpStatus.UNPROCESSABLE_ENTITY, "PIN_LIMIT_REACHED",
                    "Pin limit reached",
                    "At most " + MemberNote.PIN_LIMIT + " notes can be pinned. Unpin one first.");
        }
    }

    private static MemberNoteResponse toResponse(MemberNote n) {
        return new MemberNoteResponse(n.getId(), n.getBody(), n.isPinned(), n.getAuthorId(),
                n.getAuthorName(), n.getCreatedAt(), n.getUpdatedAt());
    }

    private Instant now() {
        // PostgreSQL keeps microseconds; truncating keeps responses equal to what a reload returns.
        return Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
    }
}
