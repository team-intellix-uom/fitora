package com.fitora.member.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The member module's public API for other modules (docs/contracts.md). Everything is scoped to
 * the current tenant: a member of another tenant is never found.
 *
 * <p>Errors: {@link MemberNotFoundException}, {@link MemberRuleException} (e.g.
 * {@code MEMBER_ARCHIVED}, {@code TRAINER_NOT_ELIGIBLE}, {@code ID_NUMBER_ALREADY_EXISTS}) and
 * {@link MemberValidationException}, with the codes of docs/api/members.md.
 *
 * <p>New members are announced with {@code com.fitora.member.events.MemberCreatedEvent}.
 */
public interface MemberApi {

    /** Pickers return at most this many rows. */
    int MAX_PICKER_LIMIT = 50;

    /** Any status, archived and erased included. */
    Optional<MemberSummary> getSummary(UUID memberId);

    /**
     * The member a scanned QR token belongs to, any status (the caller decides what an archived or
     * inactive member may do). An old, regenerated token finds nobody.
     */
    Optional<MemberSummary> findByQrToken(String qrToken);

    /**
     * The member's portal ({@code MEMBER}) user id, e.g. to notify them; empty when the member has
     * no portal account or isn't in this tenant. The auth module will set it with the account.
     */
    default Optional<UUID> findPortalUserId(UUID memberId) {
        return Optional.empty();
    }

    /** Active and inactive members assigned to {@code trainerId}, by member number. */
    List<MemberSummary> findByTrainer(UUID trainerId);

    /**
     * Assigns {@code trainerId}, or unassigns when it is {@code null}; same rules as
     * {@code PUT /api/v1/members/{id}/trainer}.
     *
     * @throws MemberNotFoundException no such member in this tenant
     * @throws MemberRuleException {@code 422 MEMBER_ARCHIVED}, {@code 422 MEMBER_ERASED} or
     *         {@code 422 TRAINER_NOT_ELIGIBLE}
     */
    MemberSummary assignTrainer(UUID memberId, UUID trainerId);

    /**
     * Active and inactive members matching {@code query} as on search (name, member number, phone,
     * email, ID number), by last name. A query shorter than 2 characters returns nothing;
     * {@code limit} is clamped to 1..{@link #MAX_PICKER_LIMIT}.
     */
    List<MemberPickerItem> searchForPicker(String query, int limit);

    /**
     * Registers an ACTIVE member, exactly as {@code POST /api/v1/members} would.
     *
     * @throws MemberValidationException invalid fields ({@code VALIDATION_FAILED},
     *         {@code BRANCH_NOT_IN_TENANT})
     * @throws MemberRuleException {@code 409 ID_NUMBER_ALREADY_EXISTS}
     */
    MemberSummary createFromLead(CreateMemberFromLead command);
}
