package com.fitora.tenant;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * {@code /api/v1/branches} against a real database, as the owner (the default
 * {@code fitora.dev.role}) of a freshly registered gym.
 */
@EnabledIf("com.fitora.tenant.TenantApiTestBase#databaseAvailable")
class BranchTests extends TenantApiTestBase {

    private UUID tenantId;
    private String mainBranchId;

    @BeforeEach
    void registerGym() {
        tenantId = registeredTenantId();
        mainBranchId = branchesAs(OWNER, null).get(0).path("id").asText();
    }

    private ResponseEntity<JsonNode> asOwner(HttpMethod method, String path, Object body) {
        return call(null, tenantId, null, method, path, body);
    }

    private JsonNode branchesAs(String role, List<UUID> branchIds) {
        ResponseEntity<JsonNode> response = call(role, tenantId, branchIds, HttpMethod.GET,
                BRANCHES, null);
        assertThat(response.getStatusCode()).as("%s", response.getBody()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private static Map<String, Object> branchBody(String name, String code) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.put("code", code);
        body.put("address", "10 " + name + " Road");
        body.put("phone", "+94112000000");
        return body;
    }

    private JsonNode created(Map<String, Object> body) {
        ResponseEntity<JsonNode> response = asOwner(HttpMethod.POST, BRANCHES, body);
        assertThat(response.getStatusCode()).as("%s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private ResponseEntity<JsonNode> patch(String id, Map<String, Object> body) {
        return asOwner(HttpMethod.PATCH, BRANCHES + "/" + id, body);
    }

    @Test
    void createsABranch() {
        Map<String, Object> body = branchBody(" Nugegoda ", " nug ");
        body.put("email", " Desk@Atlas.LK ");
        ResponseEntity<JsonNode> response = asOwner(HttpMethod.POST, BRANCHES, body);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode branch = response.getBody();
        assertThat(response.getHeaders().getLocation())
                .hasToString(BRANCHES + "/" + branch.path("id").asText());
        assertThat(branch.path("name").asText()).isEqualTo("Nugegoda");
        assertThat(branch.path("code").asText()).isEqualTo("NUG");
        assertThat(branch.path("email").asText()).isEqualTo("desk@atlas.lk");
        assertThat(branch.path("timezone").asText()).isEqualTo("Asia/Colombo");
        assertThat(branch.path("active").asBoolean()).isTrue();
        assertThat(branch.path("createdAt").asText()).isNotBlank();

        Map<String, Object> other = branchBody("Kandy", "KDY");
        other.put("timezone", "Asia/Kolkata");
        other.put("email", null);
        JsonNode kandy = created(other);
        assertThat(kandy.path("timezone").asText()).isEqualTo("Asia/Kolkata");
        assertThat(kandy.path("email").isNull()).isTrue();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM branch WHERE tenant_id = ?",
                Integer.class, tenantId)).isEqualTo(3);
    }

    @Test
    void ownersListEveryBranchByNameAndStaffOnlyTheirs() {
        String colombo = created(branchBody("colombo", "CMB")).path("id").asText();
        String nugegoda = created(branchBody("Nugegoda", "NUG")).path("id").asText();

        assertThat(values(branchesAs(OWNER, null), "name"))
                .containsExactly("colombo", "Main", "Nugegoda");
        assertThat(values(branchesAs("RECEPTIONIST", List.of(UUID.fromString(nugegoda))), "id"))
                .containsExactly(nugegoda);
        assertThat(values(branchesAs("TRAINER",
                List.of(UUID.fromString(colombo), UUID.fromString(mainBranchId))), "id"))
                .containsExactly(colombo, mainBranchId);
        assertThat(branchesAs("FINANCE", List.of(UUID.randomUUID()))).isEmpty();

        assertProblem(call("MEMBER", tenantId, null, HttpMethod.GET, BRANCHES, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(SUPER_ADMIN, null, null, HttpMethod.GET, BRANCHES, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void gymsDoNotSeeEachOthersBranches() {
        UUID otherTenant = registeredTenantId();
        String otherMain = values(call(OWNER, otherTenant, null, HttpMethod.GET, BRANCHES, null)
                .getBody(), "id").get(0);

        assertThat(values(branchesAs(OWNER, null), "id")).containsExactly(mainBranchId);
        assertProblem(patch(otherMain, Map.of("name", "Taken over")),
                HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND");
        assertProblem(patch(UUID.randomUUID().toString(), Map.of("name", "Nowhere")),
                HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND");
        // A code is unique per gym only.
        created(branchBody("Second", "SEC"));
        assertThat(call(OWNER, otherTenant, null, HttpMethod.POST, BRANCHES,
                branchBody("Second", "SEC")).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void codesAreUniqueInTheGym() {
        JsonNode problem = assertProblem(asOwner(HttpMethod.POST, BRANCHES,
                branchBody("Another main", "main")), HttpStatus.CONFLICT, "BRANCH_CODE_TAKEN");
        assertThat(fieldErrors(problem)).containsExactly("code:BRANCH_CODE_TAKEN");

        String colombo = created(branchBody("Colombo", "CMB")).path("id").asText();
        assertProblem(patch(colombo, Map.of("code", "Main")),
                HttpStatus.CONFLICT, "BRANCH_CODE_TAKEN");
        assertThat(patch(colombo, Map.of("code", "cmb")).getStatusCode())
                .as("its own code").isEqualTo(HttpStatus.OK);
    }

    @Test
    void rejectsInvalidBranches() {
        Map<String, Object> body = branchBody("C", "TOO-LONG-CODE");
        body.put("phone", "0112000000");
        body.put("timezone", "Mars/Olympus");
        body.put("address", null);
        JsonNode problem = assertProblem(asOwner(HttpMethod.POST, BRANCHES, body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("name:TOO_SHORT",
                "code:INVALID_BRANCH_CODE", "phone:INVALID_PHONE", "timezone:INVALID_TIMEZONE",
                "address:REQUIRED");

        assertThat(fieldErrors(assertProblem(asOwner(HttpMethod.POST, BRANCHES, Map.of()),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactlyInAnyOrder(
                "name:REQUIRED", "code:REQUIRED", "address:REQUIRED", "phone:REQUIRED");
    }

    @Test
    void patchChangesOnlyTheSentFields() {
        Map<String, Object> body = branchBody("Colombo", "CMB");
        body.put("email", "desk@atlas.lk");
        JsonNode before = created(body);
        String id = before.path("id").asText();

        JsonNode renamed = patch(id, Map.of("name", "Colombo 3")).getBody();
        assertThat(renamed.path("name").asText()).isEqualTo("Colombo 3");
        assertThat(renamed.path("email").asText()).as("omitted: kept").isEqualTo("desk@atlas.lk");
        assertThat(renamed.path("code").asText()).isEqualTo("CMB");
        assertThat(renamed.path("address").asText()).isEqualTo(before.path("address").asText());
        assertThat(renamed.path("createdAt").asText()).isEqualTo(before.path("createdAt").asText());

        Map<String, Object> clear = new HashMap<>();
        clear.put("email", null);
        JsonNode cleared = patch(id, clear).getBody();
        assertThat(cleared.path("email").isNull()).as("null: cleared").isTrue();
        assertThat(cleared.path("name").asText()).isEqualTo("Colombo 3");

        Map<String, Object> nullName = new HashMap<>();
        nullName.put("name", null);
        assertThat(fieldErrors(assertProblem(patch(id, nullName), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED"))).containsExactly("name:REQUIRED");
        assertThat(fieldErrors(assertProblem(patch(id, Map.of("active", "yes")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly(
                "active:INVALID_FORMAT");
        Map<String, Object> nullActive = new HashMap<>();
        nullActive.put("active", null);
        assertThat(fieldErrors(assertProblem(patch(id, nullActive), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED"))).containsExactly("active:REQUIRED");

        // The rejected requests changed nothing.
        assertThat(values(branchesAs(OWNER, null), "name")).containsExactly("Colombo 3", "Main");
        assertThat(values(branchesAs(OWNER, null), "active")).containsExactly("true", "true");
    }

    @Test
    void aGymKeepsAtLeastOneActiveBranch() {
        assertProblem(patch(mainBranchId, Map.of("active", false)),
                HttpStatus.UNPROCESSABLE_ENTITY, "LAST_ACTIVE_BRANCH");

        String second = created(branchBody("Second", "SEC")).path("id").asText();
        JsonNode main = patch(mainBranchId, Map.of("active", false)).getBody();
        assertThat(main.path("active").asBoolean()).isFalse();
        assertProblem(patch(second, Map.of("active", false)),
                HttpStatus.UNPROCESSABLE_ENTITY, "LAST_ACTIVE_BRANCH");
        // Editing an inactive branch, or the last active one without deactivating it, is fine.
        assertThat(patch(mainBranchId, Map.of("name", "Old main")).getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(patch(second, Map.of("active", true)).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(patch(mainBranchId, Map.of("active", true)).getBody().path("active")
                .asBoolean()).isTrue();
        // Inactive branches are still listed.
        patch(mainBranchId, Map.of("active", false));
        assertThat(values(branchesAs(OWNER, null), "active")).containsExactly("false", "true");
    }

    @Test
    void onlyOwnersWrite() {
        for (String role : List.of("RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER")) {
            assertProblem(call(role, tenantId, null, HttpMethod.POST, BRANCHES,
                    branchBody("Sneaky", "SNK")), HttpStatus.FORBIDDEN, "FORBIDDEN");
            assertProblem(call(role, tenantId, null, HttpMethod.PATCH,
                    BRANCHES + "/" + mainBranchId, Map.of("name", "Sneaky")),
                    HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
        assertThat(values(branchesAs(OWNER, null), "name")).containsExactly("Main");
    }

    @Test
    void writesForAGymThatDoesNotExistAre404() {
        UUID ghost = UUID.randomUUID();
        assertProblem(call(OWNER, ghost, null, HttpMethod.POST, BRANCHES,
                branchBody("Ghost", "GST")), HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
        assertThat(call(OWNER, ghost, null, HttpMethod.GET, BRANCHES, null).getBody()).isEmpty();
    }
}
