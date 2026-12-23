package com.fitora.member.support;

import java.util.UUID;

/**
 * The signed-in staff user, e.g. the author of a note.
 *
 * <p>TODO(F5): replace with {@code CurrentUser} from the auth module and delete this interface.
 */
public interface MemberCurrentStaff {

    UUID userId();

    String fullName();
}
