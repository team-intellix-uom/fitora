package com.fitora.tenant;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.ActiveProfiles;

import com.fitora.tenant.support.DevTenantSeeder;

/** The {@code dev} profile's demo gyms, with the frontend's fixed ids. */
@EnabledIf("com.fitora.tenant.TenantApiTestBase#databaseAvailable")
@ActiveProfiles("dev")
class DevTenantSeederTests extends TenantApiTestBase {

    @Autowired
    DevTenantSeeder seeder;

    @Test
    void seedsBothDemoGymsOnce() {
        seeder.run(null);
        seeder.run(null);

        assertThat(jdbc.queryForList("SELECT id FROM tenant ORDER BY slug", UUID.class))
                .containsExactly(DevTenantSeeder.ATLAS_TENANT_ID, DevTenantSeeder.PULSE_TENANT_ID);
        assertThat(jdbc.queryForList("SELECT id FROM branch ORDER BY code", UUID.class))
                .containsExactlyInAnyOrder(DevTenantSeeder.ATLAS_COLOMBO_BRANCH_ID,
                        DevTenantSeeder.ATLAS_NUGEGODA_BRANCH_ID,
                        DevTenantSeeder.PULSE_KANDY_BRANCH_ID);
    }

    @Test
    void theDefaultDevCallerIsAtlasFitnessOwner() {
        seeder.run(null);
        // No X-Dev-* headers: fitora.dev.* defaults (OWNER of Atlas Fitness).
        assertThat(values(call(null, null, null, HttpMethod.GET, BRANCHES, null).getBody(), "name"))
                .containsExactly("Colombo", "Nugegoda");
        // A receptionist defaults to the Colombo branch, like the frontend's mock auth.
        assertThat(values(call("RECEPTIONIST", null, null, HttpMethod.GET, BRANCHES, null)
                .getBody(), "id"))
                .isEqualTo(List.of(DevTenantSeeder.ATLAS_COLOMBO_BRANCH_ID.toString()));
    }
}
