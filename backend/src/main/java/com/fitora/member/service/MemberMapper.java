package com.fitora.member.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.fitora.member.domain.Address;
import com.fitora.member.domain.EmergencyContact;
import com.fitora.member.domain.HealthWarning;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.Severity;
import com.fitora.member.support.PageResponse;
import com.fitora.member.web.dto.AddressDto;
import com.fitora.member.web.dto.EmergencyContactResponse;
import com.fitora.member.web.dto.HealthWarningResponse;
import com.fitora.member.web.dto.MemberResponse;
import com.fitora.member.web.dto.MemberSummaryResponse;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/** Entity to response DTO. Call it inside the service transaction (collections are lazy). */
@Component
class MemberMapper {

    private final BranchApi branches;

    MemberMapper(BranchApi branches) {
        this.branches = branches;
    }

    /** A page of summaries, with the home branch names looked up in one call. */
    PageResponse<MemberSummaryResponse> toSummaryPage(Page<Member> page) {
        Map<UUID, BranchSummary> homeBranches = branches.findBranches(
                page.getContent().stream().map(Member::getHomeBranchId).toList());
        return PageResponse.of(page, m -> {
            BranchSummary branch = homeBranches.get(m.getHomeBranchId());
            return toSummary(m, branch == null ? null : branch.name());
        });
    }

    private MemberSummaryResponse toSummary(Member m, String homeBranchName) {
        List<HealthWarning> active = activeWarnings(m);
        return new MemberSummaryResponse(
                m.getId(),
                m.getMemberNumber(),
                m.getFirstName(),
                m.getLastName(),
                m.getPreferredName(),
                m.getPhone(),
                m.getEmail(),
                photoUrl(m),
                m.getStatus(),
                m.getHomeBranchId(),
                homeBranchName,
                m.getAssignedTrainerId(),
                trainerName(m),
                m.getJoinedOn(),
                active.size(),
                highestSeverity(active));
    }

    MemberResponse toResponse(Member m) {
        List<HealthWarning> active = activeWarnings(m);
        return new MemberResponse(
                m.getId(),
                m.getMemberNumber(),
                m.getFirstName(),
                m.getLastName(),
                m.getPreferredName(),
                m.getPhone(),
                m.getEmail(),
                photoUrl(m),
                m.getStatus(),
                m.getHomeBranchId(),
                branchName(m.getHomeBranchId()),
                m.getAssignedTrainerId(),
                trainerName(m),
                m.getJoinedOn(),
                active.size(),
                highestSeverity(active),
                m.getGender(),
                m.getDateOfBirth(),
                toDto(m.getAddress()),
                m.getIdType(),
                m.getIdNumber(),
                m.getQrToken(),
                m.getPortalAccess(),
                m.getEmergencyContacts().stream().map(MemberMapper::toDto).toList(),
                // Active first; the stable sort keeps entry order within each group.
                m.getHealthWarnings().stream()
                        .sorted(Comparator.comparing(HealthWarning::isActive).reversed())
                        .map(MemberMapper::toDto)
                        .toList(),
                m.getArchivedAt(),
                m.getArchiveReason(),
                m.getCreatedAt(),
                m.getUpdatedAt());
    }

    /** The branch's name, or {@code null} if it isn't a branch of this gym (it always is). */
    private String branchName(UUID branchId) {
        return branches.findBranch(branchId).map(BranchSummary::name).orElse(null);
    }

    private static List<HealthWarning> activeWarnings(Member m) {
        return m.getHealthWarnings().stream().filter(HealthWarning::isActive).toList();
    }

    private static Severity highestSeverity(List<HealthWarning> active) {
        return active.stream()
                .map(HealthWarning::getSeverity)
                .max(Comparator.naturalOrder())
                .orElse(null);
    }

    // TODO(M2): pre-signed photo URL once photo upload (PUT /{id}/photo) is built.
    private static String photoUrl(Member m) {
        return null;
    }

    // TODO(M2): trainer name from the training module's api once trainer assignment is built.
    private static String trainerName(Member m) {
        return null;
    }

    private static AddressDto toDto(Address a) {
        return new AddressDto(a.getLine1(), a.getLine2(), a.getCity(), a.getPostalCode());
    }

    private static EmergencyContactResponse toDto(EmergencyContact c) {
        return new EmergencyContactResponse(
                c.getId(), c.getName(), c.getRelationship(), c.getPhone(), c.getAlternatePhone());
    }

    private static HealthWarningResponse toDto(HealthWarning w) {
        return new HealthWarningResponse(w.getId(), w.getCondition(), w.getSeverity(), w.getNotes(),
                w.isActive(), w.getCreatedAt(), w.getUpdatedAt());
    }
}
