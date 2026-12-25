package com.fitora.attendance.support;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * The signed-in user of the current request, as far as attendance needs it. The tenant comes
 * from {@code TenantContext}.
 *
 * <p>TODO(F5): replace with auth's {@code CurrentUser} and delete this interface and
 * {@link DevAttendanceCaller}.
 */
public interface AttendanceCaller {

    AttendanceRole role();

    /** Branches the caller may act in; empty means every branch (an owner). */
    List<UUID> branchIds();

    /** The staff user's id, or {@code null} while there is no authentication. */
    default UUID userId() {
        return null;
    }

    /** The member record of a {@code MEMBER} user; {@code null} for staff. */
    default UUID memberId() {
        return null;
    }

    default boolean hasRole(AttendanceRole... roles) {
        return Arrays.asList(roles).contains(role());
    }

    /** Whether the caller may act in {@code branchId} (an owner may act in every branch). */
    default boolean canActIn(UUID branchId) {
        return role() == AttendanceRole.OWNER || branchIds().contains(branchId);
    }
}
