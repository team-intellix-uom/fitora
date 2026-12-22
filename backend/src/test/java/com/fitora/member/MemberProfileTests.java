package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code GET /api/v1/members/{id}} and {@code PUT /api/v1/members/{id}}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberProfileTests extends MemberApiTestBase {

    @Test
    void returnsTheProfile() {
        JsonNode created = registered(validRegisterBody());

        ResponseEntity<JsonNode> response = get(MEMBERS + "/" + created.get("id").asText());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo(created);
    }

    @Test
    void unknownMemberIsNotFound() {
        JsonNode problem = assertProblem(get(MEMBERS + "/" + UUID.randomUUID()),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");

        assertThat(problem.get("type").asText()).isEqualTo("https://fitora.lk/problems/member-not-found");
        assertThat(problem.get("instance").asText()).startsWith(MEMBERS + "/");
    }

    @Test
    void nonUuidIdIsNotFound() {
        assertProblem(get(MEMBERS + "/not-a-uuid"), HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void memberOfAnotherTenantIsNotFound() {
        JsonNode created = registeredInPulse(validRegisterBody());
        String id = created.get("id").asText();

        assertProblem(get(MEMBERS + "/" + id), HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(put(MEMBERS + "/" + id, updateBodyFrom(created)), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");
        assertProblem(post(MEMBERS + "/" + id + "/archive", null), HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void rejectsMovingToABranchOfAnotherGym() {
        JsonNode created = registered(validRegisterBody());
        Map<String, Object> body = updateBodyFrom(created);
        body.put("homeBranchId", PULSE_BRANCH.toString());

        JsonNode problem = assertProblem(put(MEMBERS + "/" + created.get("id").asText(), body),
                HttpStatus.BAD_REQUEST, "BRANCH_NOT_IN_TENANT");

        assertThat(fieldErrors(problem)).containsExactly("homeBranchId:BRANCH_NOT_IN_TENANT");
        assertThat(get(MEMBERS + "/" + created.get("id").asText()).getBody()
                .get("homeBranchId").asText()).isEqualTo(MAIN_BRANCH.toString());
    }

    @Test
    void updatesPersonalDetailsAndStatus() {
        JsonNode created = registered(validRegisterBody());
        String id = created.get("id").asText();
        Map<String, Object> body = updateBodyFrom(created);
        body.put("lastName", "  Fernando ");
        body.put("phone", "+94770000000");
        body.put("email", null);
        body.put("status", "INACTIVE");
        body.put("homeBranchId", OTHER_BRANCH.toString());

        ResponseEntity<JsonNode> response = put(MEMBERS + "/" + id, body);

        assertThat(response.getStatusCode()).as("body: %s", response.getBody()).isEqualTo(HttpStatus.OK);
        JsonNode updated = response.getBody();
        assertThat(updated.get("lastName").asText()).isEqualTo("Fernando");
        assertThat(updated.get("phone").asText()).isEqualTo("+94770000000");
        assertThat(updated.get("email").isNull()).isTrue();
        assertThat(updated.get("status").asText()).isEqualTo("INACTIVE");
        assertThat(updated.get("homeBranchId").asText()).isEqualTo(OTHER_BRANCH.toString());
        assertThat(updated.get("homeBranchName").asText()).isEqualTo(OTHER_BRANCH_NAME);
        // Untouched: number, QR token, contacts and warnings.
        assertThat(updated.get("memberNumber")).isEqualTo(created.get("memberNumber"));
        assertThat(updated.get("qrToken")).isEqualTo(created.get("qrToken"));
        assertThat(updated.get("emergencyContacts")).isEqualTo(created.get("emergencyContacts"));
        assertThat(updated.get("healthWarnings")).isEqualTo(created.get("healthWarnings"));

        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(updated);
    }

    @Test
    void updateRejectsArchivedStatus() {
        JsonNode created = registered(validRegisterBody());
        Map<String, Object> body = updateBodyFrom(created);
        body.put("status", "ARCHIVED");

        JsonNode problem = assertProblem(put(MEMBERS + "/" + created.get("id").asText(), body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("status:INVALID_STATUS");
    }

    @Test
    void updateOfAnArchivedMemberIsRefused() {
        JsonNode created = registered(validRegisterBody());
        String id = created.get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(put(MEMBERS + "/" + id, updateBodyFrom(created)),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void updateRefusesAnotherMembersIdNumber() {
        JsonNode first = registered(validRegisterBody());
        JsonNode second = registered(validRegisterBody());
        Map<String, Object> body = updateBodyFrom(second);
        body.put("idNumber", first.get("idNumber").asText());

        JsonNode problem = assertProblem(put(MEMBERS + "/" + second.get("id").asText(), body),
                HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");

        assertThat(problem.get("existingMemberId").asText()).isEqualTo(first.get("id").asText());
    }
}
