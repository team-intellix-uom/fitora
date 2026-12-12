package com.fitora.member.api;

import java.util.UUID;

/**
 * What another module needs to show or check a member: name, number, photo, status, home branch
 * and whether staff must see a health warning.
 *
 * @param photoUrl pre-signed URL, or {@code null} when there is no photo
 * @param hasActiveHealthWarnings at least one active health warning
 */
public record MemberSummary(
        UUID id,
        String memberNumber,
        String firstName,
        String lastName,
        String preferredName,
        String photoUrl,
        MemberApiStatus status,
        UUID homeBranchId,
        String homeBranchName,
        UUID assignedTrainerId,
        boolean hasActiveHealthWarnings) {

    /** "First Last", the way lists show a member. */
    public String fullName() {
        return firstName + " " + lastName;
    }
}
