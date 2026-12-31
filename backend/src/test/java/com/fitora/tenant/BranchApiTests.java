package com.fitora.tenant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;
import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.TenantApi;
import com.fitora.tenant.api.TenantInfo;
import com.fitora.tenant.api.TenantStatus;

/** {@link BranchApi} and {@link TenantApi}, as other modules call them. */
@EnabledIf("com.fitora.tenant.TenantApiTestBase#databaseAvailable")
class BranchApiTests extends TenantApiTestBase {

    @Autowired
    BranchApi branchApi;

    @Autowired
    TenantApi tenantApi;

    private UUID mainBranchOf(UUID tenantId) {
        return UUID.fromString(call(OWNER, tenantId, null, HttpMethod.GET, BRANCHES, null)
                .getBody().get(0).path("id").asText());
    }

    @Test
    void checksBranchesAgainstTheirTenant() {
        UUID atlas = registeredTenantId();
        UUID pulse = registeredTenantId();
        UUID atlasMain = mainBranchOf(atlas);
        UUID pulseMain = mainBranchOf(pulse);

        assertThat(branchApi.isBranchOfTenant(atlas, atlasMain)).isTrue();
        assertThat(branchApi.isBranchOfTenant(pulse, atlasMain)).isFalse();
        assertThat(branchApi.isBranchOfTenant(atlas, UUID.randomUUID())).isFalse();
        assertThat(branchApi.isBranchOfTenant(atlas, null)).isFalse();
        assertThat(branchApi.isBranchOfTenant(null, atlasMain)).isFalse();

        try (TenantContext.Scope ignored = TenantContext.enter(atlas)) {
            assertThat(branchApi.isBranchOfCurrentTenant(atlasMain)).isTrue();
            assertThat(branchApi.isBranchOfCurrentTenant(pulseMain)).isFalse();
            assertThat(branchApi.findBranch(pulseMain)).isEmpty();
            assertThat(branchApi.findBranch(null)).isEmpty();

            BranchSummary main = branchApi.findBranch(atlasMain).orElseThrow();
            assertThat(main).isEqualTo(
                    new BranchSummary(atlasMain, "Main", "MAIN", "Asia/Colombo", true));
        }
    }

    @Test
    void findsAndListsTheCurrentTenantsBranches() {
        UUID atlas = registeredTenantId();
        UUID pulse = registeredTenantId();
        UUID atlasMain = mainBranchOf(atlas);
        UUID pulseMain = mainBranchOf(pulse);
        UUID colombo = UUID.fromString(call(OWNER, atlas, null, HttpMethod.POST, BRANCHES,
                Map.of("name", "Colombo", "code", "CMB", "address", "10 Galle Rd",
                        "phone", "+94112000000")).getBody().path("id").asText());
        call(OWNER, atlas, null, HttpMethod.PATCH, BRANCHES + "/" + colombo,
                Map.of("active", false));

        try (TenantContext.Scope ignored = TenantContext.enter(atlas)) {
            Map<UUID, BranchSummary> found = branchApi.findBranches(
                    Arrays.asList(atlasMain, colombo, pulseMain, null, UUID.randomUUID(), colombo));
            assertThat(found).containsOnlyKeys(atlasMain, colombo);
            assertThat(found.get(colombo).active()).isFalse();
            assertThat(branchApi.findBranches(List.of())).isEmpty();

            assertThat(branchApi.listBranches()).extracting(BranchSummary::name)
                    .containsExactly("Colombo", "Main");
        }
    }

    @Test
    void needsABoundTenant() {
        assertThatThrownBy(() -> branchApi.listBranches())
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> branchApi.findBranch(UUID.randomUUID()))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void tenantApiFindsGymsBySlugOrId() {
        Map<String, Object> body = registerBody();
        gym(body).put("slug", "pulse-studio");
        gym(body).put("name", "Pulse Studio");
        UUID id = UUID.fromString(registered(body).path("id").asText());

        TenantInfo info = tenantApi.findBySlug("  Pulse-Studio ").orElseThrow();
        assertThat(info).isEqualTo(new TenantInfo(id, "Pulse Studio", "pulse-studio",
                TenantStatus.TRIAL, "Asia/Colombo", CurrencyCode.LKR));
        assertThat(info.operational()).isTrue();
        assertThat(tenantApi.findById(id)).contains(info);
        assertThat(tenantApi.findBySlug("nope")).isEmpty();
        assertThat(tenantApi.findBySlug(null)).isEmpty();
        assertThat(tenantApi.findById(null)).isEmpty();

        call(SUPER_ADMIN, null, null, HttpMethod.PATCH, TENANTS + "/" + id + "/status",
                Map.of("action", "SUSPEND", "reason", "Unpaid"));
        assertThat(tenantApi.findById(id).orElseThrow().operational()).isFalse();
    }
}
