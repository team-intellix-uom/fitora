package com.fitora.member.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.fitora.common.api.PageResponse;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberSummary;
import com.fitora.member.domain.Address;
import com.fitora.member.domain.EmergencyContact;
import com.fitora.member.domain.HealthWarning;
import com.fitora.member.domain.Member;
import com.fitora.member.domain.Severity;
import com.fitora.member.support.MemberTrainerDirectory;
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

    private static final Comparator<HealthWarning> WARNING_ORDER =
            Comparator.comparing(HealthWarning::isActive).reversed()
                    .thenComparing(HealthWarning::getCreatedAt)
                    .thenComparing(HealthWarning::getId);

    private final BranchApi branches;
    private final MemberTrainerDirectory trainers;

    MemberMapper(BranchApi branches, MemberTrainerDirectory trainers) {
        this.branches = branches;
        this.trainers = trainers;
    }

    /** A page of summaries, with the home branch names looked up in one call. */
    PageResponse<MemberSummaryResponse> toSummaryPage(Page<Member> page) {
        Map<UUID, BranchSummary> homeBranches = branches.findBranches(
                page.getContent().stream().map(Member::getHomeBranchId).toList());
        return PageResponse.from(page, m -> {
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
                toContacts(m),
                toWarnings(m),
                m.getArchivedAt(),
                m.getArchiveReason(),
                m.getErasedAt(),
                m.getCreatedAt(),
                m.getUpdatedAt());
    }

    /** For {@code MemberApi}: no entity or domain type leaves the module. */
    MemberSummary toApiSummary(Member m) {
        return new MemberSummary(
                m.getId(),
                m.getMemberNumber(),
                m.getFirstName(),
                m.getLastName(),
                m.getPreferredName(),
                photoUrl(m),
                MemberApiStatus.valueOf(m.getStatus().name()),
                m.getHomeBranchId(),
                branchName(m.getHomeBranchId()),
                m.getAssignedTrainerId(),
                !activeWarnings(m).isEmpty());
    }

    MemberPickerItem toPickerItem(Member m) {
        return new MemberPickerItem(
                m.getId(),
                m.getMemberNumber(),
                m.getFirstName(),
                m.getLastName(),
                m.getPreferredName(),
                m.getPhone(),
                photoUrl(m),
                MemberApiStatus.valueOf(m.getStatus().name()));
    }

    /** In entry order. */
    List<EmergencyContactResponse> toContacts(Member m) {
        return m.getEmergencyContacts().stream().map(MemberMapper::toDto).toList();
    }

    /**
     * Active first, then oldest first. The id breaks ties (warnings added in one request share
     * {@code createdAt}), so a write and a later read list them in the same order.
     */
    List<HealthWarningResponse> toWarnings(Member m) {
        return m.getHealthWarnings().stream()
                .sorted(WARNING_ORDER)
                .map(MemberMapper::toDto)
                .toList();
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

    private String trainerName(Member m) {
        return m.getAssignedTrainerId() == null ? null : trainers.trainerName(m.getAssignedTrainerId());
    }

    private static AddressDto toDto(Address a) {
        if (a == null) {
            return null; // erased
        }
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
