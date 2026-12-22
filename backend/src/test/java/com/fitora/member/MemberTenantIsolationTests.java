package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Tenant A's members are invisible to tenant B (docs/api/members.md: a member of another tenant is
 * always {@code 404 MEMBER_NOT_FOUND}). Tenant A is Atlas (the default dev gym), tenant B is Pulse,
 * selected with {@code X-Dev-Tenant-Id}: real gyms from the tenant module's dev seed, not rows moved
 * by SQL.
 */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberTenantIsolationTests extends MemberApiTestBase {

    /** A request as an OWNER of Pulse in its Kandy branch. */
    private ResponseEntity<JsonNode> asPulse(HttpMethod method, String path, Object body) {
        return callAs(PULSE, method, path, body, PULSE_BRANCH);
    }

    @Test
    void storesTheTenantOnTheMemberAndItsChildRows() {
        UUID id = UUID.fromString(registered(validRegisterBody()).get("id").asText());

        for (String table : new String[] {
                "member WHERE id = ?",
                "member_emergency_contact WHERE member_id = ?",
                "member_health_warning WHERE member_id = ?"}) {
            assertThat(jdbc.queryForList("SELECT DISTINCT tenant_id FROM " + table, UUID.class, id))
                    .as(table)
                    .containsExactly(ATLAS);
        }
    }

    @Test
    void anotherGymCannotGetIt() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(asPulse(HttpMethod.GET, MEMBERS + "/" + id, null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void anotherGymCannotFindItBySearch() {
        JsonNode member = registered(validRegisterBody());

        for (String query : new String[] {
                "",
                "status=ACTIVE&status=INACTIVE&status=ARCHIVED",
                "search=" + member.get("memberNumber").asText(),
                "search=" + member.get("lastName").asText(),
                "search=" + member.get("idNumber").asText()}) {
            ResponseEntity<JsonNode> response = asPulse(HttpMethod.GET, MEMBERS + "?" + query, null);
            assertThat(response.getStatusCode()).as("%s: %s", query, response.getBody())
                    .isEqualTo(HttpStatus.OK);
            assertThat(response.getBody().get("totalElements").asLong()).as(query).isZero();
        }
    }

    @Test
    void anotherGymCannotUpdateArchiveOrRestoreIt() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        Map<String, Object> update = updateBodyFrom(member);
        update.put("lastName", "Hijacked");
        update.put("homeBranchId", PULSE_BRANCH.toString());

        assertProblem(asPulse(HttpMethod.PUT, MEMBERS + "/" + id, update),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(asPulse(HttpMethod.POST, MEMBERS + "/" + id + "/archive",
                        Map.of("reason", "Not ours")),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(asPulse(HttpMethod.POST, MEMBERS + "/" + id + "/restore", null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");

        // Tenant A still sees it exactly as registered.
        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(member);
    }

    @Test
    void anArchivedMemberCannotBeRestoredByAnotherGym() {
        String id = registered(validRegisterBody()).get("id").asText();
        JsonNode archived = post(MEMBERS + "/" + id + "/archive", null).getBody();

        assertProblem(asPulse(HttpMethod.POST, MEMBERS + "/" + id + "/restore", null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");

        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(archived);
    }

    @Test
    void eachGymHasItsOwnNumbersAndIdDocuments() {
        Map<String, Object> body = validRegisterBody();
        JsonNode inAtlas = registered(body);
        // Same ID document in another gym: no clash, and numbering starts again.
        JsonNode inPulse = registeredInPulse(body);

        assertThat(inAtlas.get("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(inPulse.get("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(inPulse.get("homeBranchName").asText()).isEqualTo("Kandy");
        assertThat(ids(get(MEMBERS).getBody())).containsExactly(inAtlas.get("id").asText());
        assertThat(ids(asPulse(HttpMethod.GET, MEMBERS, null).getBody()))
                .containsExactly(inPulse.get("id").asText());
    }

    private static List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("content").forEach(m -> ids.add(m.get("id").asText()));
        return ids;
    }
}
