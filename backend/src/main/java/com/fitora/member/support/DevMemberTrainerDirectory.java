package com.fitora.member.support;

import java.util.UUID;

import org.springframework.stereotype.Component;

/**
 * Temporary: staff users don't exist yet, so every trainer id counts as eligible and has no name.
 *
 * <p>TODO(M2-3): delete once a real {@link MemberTrainerDirectory} checks staff users.
 */
@Component
public class DevMemberTrainerDirectory implements MemberTrainerDirectory {

    @Override
    public boolean isEligible(UUID tenantId, UUID trainerId, UUID branchId) {
        return trainerId != null;
    }

    @Override
    public String trainerName(UUID trainerId) {
        return null;
    }
}
