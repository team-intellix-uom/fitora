package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApi;

/**
 * CRM's {@code POST /api/v1/leads/{id}/convert} with the real {@link MemberApi} bean (CRM's own
 * tests use a fake): the member and the CONVERTED lead commit together.
 */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberLeadConversionTests extends MemberApiTestBase {

    private static final String LEADS = "/api/v1/leads";

    @Autowired
    MemberApi api;

    @Autowired
    TransactionTemplate transactions;

    @BeforeEach
    void cleanLeads() {
        jdbc.execute("TRUNCATE lead CASCADE");
    }

    @Test
    void convertRegistersTheMemberAndMarksTheLead() {
        String leadId = lead();

        ResponseEntity<JsonNode> response = post(LEADS + "/" + leadId + "/convert", convertBody());

        assertThat(response.getStatusCode()).as("%s", response.getBody()).isEqualTo(HttpStatus.OK);
        JsonNode member = response.getBody().get("member");
        assertThat(member.get("memberNumber").asText()).isEqualTo("MEM-000001");
        JsonNode profile = get(MEMBERS + "/" + member.get("id").asText()).getBody();
        assertThat(profile.get("firstName").asText()).isEqualTo("Nimal");
        assertThat(profile.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(profile.get("homeBranchId").asText()).as("the lead's branch")
                .isEqualTo(MAIN_BRANCH.toString());

        JsonNode lead = get(LEADS + "/" + leadId).getBody();
        assertThat(lead.get("status").asText()).isEqualTo("CONVERTED");
        assertThat(lead.get("convertedMember").get("id").asText())
                .isEqualTo(member.get("id").asText());
        assertThat(lead.get("convertedMember").get("memberNumber").asText())
                .isEqualTo("MEM-000001");
    }

    @Test
    void aDuplicateIdNamesTheExistingMemberAndLeavesTheLeadOpen() {
        Map<String, Object> body = convertBody();
        Map<String, Object> existingBody = validRegisterBody();
        existingBody.put("idNumber", body.get("idNumber"));
        JsonNode existing = registered(existingBody);
        String leadId = lead();

        JsonNode problem = assertProblem(post(LEADS + "/" + leadId + "/convert", body),
                HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");

        assertThat(problem.get("existingMemberId").asText()).isEqualTo(existing.get("id").asText());
        assertThat(problem.get("existingMemberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(fieldErrors(problem)).containsExactly("idNumber:ID_NUMBER_ALREADY_EXISTS");
        assertStillOpen(leadId, 1);
    }

    @Test
    void invalidFieldsAreRefusedAsOnRegister() {
        String leadId = lead();
        Map<String, Object> body = convertBody();
        body.put("firstName", " ");
        body.put("idNumber", "123");

        JsonNode problem = assertProblem(post(LEADS + "/" + leadId + "/convert", body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem))
                .containsExactlyInAnyOrder("firstName:REQUIRED", "idNumber:INVALID_NIC");
        assertStillOpen(leadId, 0);
    }

    @Test
    void createFromLeadJoinsTheCallersTransaction() {
        transactions.executeWithoutResult(status -> {
            UUID id = api.createFromLead(MemberApiTests.lead("199512345678")).id();
            assertThat(api.getSummary(id)).isPresent();
            status.setRollbackOnly();
        });

        assertThat(memberCount()).isZero();
        assertThat(registered(validRegisterBody()).get("memberNumber").asText())
                .as("the number is given back").isEqualTo("MEM-000001");
    }

    private String lead() {
        ResponseEntity<JsonNode> response = post(LEADS, Map.of("firstName", "Nimal",
                "lastName", "Perera", "phone", "+94771234567", "source", "WALK_IN"));
        assertThat(response.getStatusCode()).as("%s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody().get("id").asText();
    }

    /** The register fields that convert takes, without a home branch (default: the lead's). */
    private Map<String, Object> convertBody() {
        Map<String, Object> body = validRegisterBody();
        body.remove("healthWarnings");
        body.remove("createPortalAccess");
        return body;
    }

    private void assertStillOpen(String leadId, int members) {
        assertThat(get(LEADS + "/" + leadId).getBody().get("status").asText()).isEqualTo("NEW");
        assertThat(memberCount()).isEqualTo(members);
    }

    private int memberCount() {
        return jdbc.queryForObject("SELECT count(*) FROM member", Integer.class);
    }
}
