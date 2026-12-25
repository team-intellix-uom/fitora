package com.fitora.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.auth.api.NewUser;
import com.fitora.auth.api.Roles;
import com.fitora.auth.api.UserProvisioningApi;
import com.fitora.common.api.ApiException;

/** {@code UserProvisioningApi.createUser}. */
class UserProvisioningTests extends AuthApiTestBase {

    private static final String EMAIL = "Test-New@Gym.lk";

    @Autowired
    UserProvisioningApi provisioning;

    private UUID create(UUID tenantId, String password, Roles role, List<UUID> branches,
            UUID memberId) {
        return provisioning.createUser(new NewUser(tenantId, EMAIL, password, "Test User",
                null, role, branches, memberId));
    }

    @Test
    void theNewUserCanSignIn() {
        UUID memberId = UUID.randomUUID();
        UUID id = create(ATLAS_ID, "gymrat2026", Roles.MEMBER, List.of(), memberId);

        JsonNode user = tryLogin(ATLAS, "test-new@gym.lk", "gymrat2026").getBody().path("user");
        assertThat(user.path("id").asText()).isEqualTo(id.toString());
        assertThat(user.path("memberId").asText()).isEqualTo(memberId.toString());
        assertThat(user.path("emailVerified").asBoolean()).isFalse();
        assertThat(jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?",
                String.class, id)).startsWith("$2a$12$");
    }

    @Test
    void anEmailIsUniqueWithinAGym() {
        create(ATLAS_ID, "gymrat2026", Roles.OWNER, List.of(), null);
        create(PULSE_ID, "gymrat2026", Roles.OWNER, List.of(), null);
        assertCode("EMAIL_ALREADY_EXISTS",
                () -> create(ATLAS_ID, "gymrat2026", Roles.OWNER, List.of(), null));
    }

    @Test
    void checksThePasswordAndTheBranches() {
        assertCode("PASSWORD_POLICY",
                () -> create(ATLAS_ID, "short1", Roles.OWNER, List.of(), null));
        assertCode("BRANCH_NOT_IN_TENANT",
                () -> create(ATLAS_ID, "gymrat2026", Roles.TRAINER, List.of(KANDY), null));
        // Without branches, "all branches" would be read into it.
        assertThatThrownBy(() -> create(ATLAS_ID, "gymrat2026", Roles.TRAINER, List.of(), null))
                .hasMessageContaining("branches");
        assertThatThrownBy(() -> create(ATLAS_ID, "gymrat2026", Roles.SUPER_ADMIN, List.of(), null))
                .hasMessageContaining("PlatformUser");
    }

    private static void assertCode(String code, org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo(code));
    }
}
