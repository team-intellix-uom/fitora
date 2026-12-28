package com.fitora.member.support;

import java.util.UUID;

/**
 * What the member module needs to know about trainers (staff users with role {@code TRAINER}).
 *
 * <p>TODO(M2-3): implement on top of the staff users / training module's api once they exist,
 * and delete {@link DevMemberTrainerDirectory}.
 */
public interface MemberTrainerDirectory {

    /**
     * Whether {@code trainerId} is an {@code ACTIVE} staff user of {@code tenantId} with role
     * {@code TRAINER} whose branches include {@code branchId} (docs/api/members.md, assign trainer).
     */
    boolean isEligible(UUID tenantId, UUID trainerId, UUID branchId);

    /** The trainer's display name, or {@code null} when unknown. */
    String trainerName(UUID trainerId);
}
