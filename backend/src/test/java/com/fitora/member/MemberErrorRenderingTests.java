package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * The exact ProblemDetail bodies of the member endpoints, one per kind of error. They must not
 * change with the handler that renders them (the shared one or {@code MemberProblemAdvice}).
 */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberErrorRenderingTests extends MemberApiTestBase {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void notFound() {
        String path = MEMBERS + "/" + UUID.randomUUID();
        assertBody(get(path), 404, "MEMBER_NOT_FOUND", "Member not found",
                "No such member in this tenant.", path, Map.of());
        assertBody(get(MEMBERS + "/not-a-uuid"), 404, "MEMBER_NOT_FOUND", "Member not found",
                "No such member in this tenant.", MEMBERS + "/not-a-uuid", Map.of());
    }

    @Test
    void noteNotFound() {
        String notes = member() + "/notes/";
        for (String noteId : List.of(UUID.randomUUID().toString(), "not-a-uuid")) {
            assertBody(delete(notes + noteId), 404, "NOTE_NOT_FOUND", "Note not found",
                    "No such note on this member.", notes + noteId, Map.of());
        }
    }

    @Test
    void brokenRules() {
        String path = member();
        assertBody(post(path + "/restore", null), 422, "MEMBER_NOT_ARCHIVED", "Member not archived",
                "Only an archived member can be restored.", path + "/restore", Map.of());
        for (int i = 0; i < 5; i++) {
            post(path + "/notes", Map.of("body", "Pinned", "pinned", true));
        }
        assertBody(post(path + "/notes", Map.of("body", "Sixth", "pinned", true)), 422,
                "PIN_LIMIT_REACHED", "Pin limit reached",
                "At most 5 notes can be pinned. Unpin one first.", path + "/notes", Map.of());
        post(path + "/archive", null);
        assertBody(post(path + "/archive", null), 422, "MEMBER_ALREADY_ARCHIVED",
                "Member already archived", "This member is already archived.", path + "/archive",
                Map.of());
        assertBody(post(path + "/qr-token", null), 422, "MEMBER_ARCHIVED", "Member archived",
                "Restore the member before changing it.", path + "/qr-token", Map.of());
    }

    @Test
    void emailRequiredForPortal() {
        JsonNode member = registered(validRegisterBody());
        jdbc.update("UPDATE member SET portal_access = 'ACTIVE'");
        Map<String, Object> body = updateBodyFrom(member);
        body.put("email", null);
        String path = MEMBERS + "/" + member.get("id").asText();
        assertBody(put(path, body), 422, "EMAIL_REQUIRED_FOR_PORTAL",
                "Email required for portal access",
                "This member has portal access, so the email can't be cleared.", path, Map.of());
    }

    @Test
    void duplicateIdNamesTheExistingMember() {
        Map<String, Object> body = validRegisterBody();
        JsonNode existing = registered(body);
        assertBody(register(body), 409, "ID_NUMBER_ALREADY_EXISTS", "ID number already registered",
                "Another member of this gym is registered with the same ID.", MEMBERS,
                Map.of("existingMemberId", existing.get("id").asText(),
                        "existingMemberNumber", existing.get("memberNumber").asText()));
    }

    @Test
    void branchHeader() {
        assertBody(call(HttpMethod.GET, MEMBERS, null, null), 400, "BRANCH_REQUIRED",
                "Branch required", "Select a branch (X-Branch-Id header) first.", MEMBERS, Map.of());
        assertBody(call(HttpMethod.GET, MEMBERS, null, PULSE_BRANCH), 403, "FORBIDDEN", "Forbidden",
                "You can't act in this branch.", MEMBERS, Map.of());
    }

    @Test
    void fieldProblemsFoundByTheService() {
        Map<String, Object> body = validRegisterBody();
        body.put("homeBranchId", PULSE_BRANCH.toString());
        assertBody(register(body), 400, "BRANCH_NOT_IN_TENANT", "Invalid request",
                "The home branch is not a branch of this gym.", MEMBERS,
                fieldErrors("homeBranchId", "This branch doesn't belong to this gym.",
                        "BRANCH_NOT_IN_TENANT"));
        assertBody(get(MEMBERS + "?sort=phone"), 400, "VALIDATION_FAILED", "Validation failed",
                "Sort by memberNumber, lastName, joinedOn or createdAt.", MEMBERS,
                fieldErrors("sort", "This field can't be sorted on.", "INVALID_SORT"));
    }

    @Test
    void invalidBody() {
        Map<String, Object> body = validRegisterBody();
        body.put("phone", "0771234567");
        assertBody(register(body), 400, "VALIDATION_FAILED", "Validation failed",
                "Some fields are invalid.", MEMBERS,
                fieldErrors("phone", "Enter a valid phone number.", "INVALID_PHONE"));

        String path = member() + "/emergency-contacts";
        assertBody(put(path, List.of()), 400, "VALIDATION_FAILED", "Validation failed",
                "Some fields are invalid.", path,
                fieldErrors("emergencyContacts", "Add at least one.", "MIN_ONE"));
    }

    @Test
    void unreadableBodyAndParameters() {
        Map<String, Object> body = validRegisterBody();
        body.put("gender", "ROBOT");
        assertBody(register(body), 400, "VALIDATION_FAILED", "Validation failed",
                "The request body is malformed.", MEMBERS,
                fieldErrors("gender", "This value has the wrong format.", "INVALID_FORMAT"));

        String path = member() + "/health-warnings";
        assertBody(put(path, List.of(Map.of("condition", "Asthma", "severity", "EXTREME"))), 400,
                "VALIDATION_FAILED", "Validation failed", "The request body is malformed.", path,
                fieldErrors("healthWarnings[0].severity", "This value has the wrong format.",
                        "INVALID_FORMAT"));

        assertBody(get(MEMBERS + "?status=GONE"), 400, "VALIDATION_FAILED", "Validation failed",
                "A parameter has the wrong format.", MEMBERS,
                fieldErrors("status", "This value has the wrong format.", "INVALID_FORMAT"));
    }

    private String member() {
        return MEMBERS + "/" + registered(validRegisterBody()).get("id").asText();
    }

    private static Map<String, Object> fieldErrors(String field, String message, String code) {
        return Map.of("fieldErrors",
                List.of(Map.of("field", field, "message", message, "code", code)));
    }

    private static void assertBody(ResponseEntity<JsonNode> response, int status, String code,
            String title, String detail, String instance, Map<String, Object> extensions) {
        JsonNode body = assertProblem(response, HttpStatus.valueOf(status), code);
        Map<String, Object> expected = new HashMap<>(extensions);
        expected.put("type", "https://fitora.lk/problems/" + code.toLowerCase().replace('_', '-'));
        expected.put("title", title);
        expected.put("status", status);
        expected.put("detail", detail);
        expected.put("instance", instance);
        expected.put("code", code);
        assertThat(body).isEqualTo(JSON.valueToTree(expected));
    }
}
