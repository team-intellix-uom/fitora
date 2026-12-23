package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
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
import com.fitora.member.support.DevMemberCurrentStaff;

/** {@code /api/v1/members/{id}/notes}: list, add, edit/pin, delete. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberNotesTests extends MemberApiTestBase {

    @Test
    void addsANoteWrittenByTheCurrentStaffUser() {
        String id = registered(validRegisterBody()).get("id").asText();

        ResponseEntity<JsonNode> response = post(notesPath(id), Map.of("body", "  Prefers mornings  "));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode note = response.getBody();
        assertThat(note.get("body").asText()).isEqualTo("Prefers mornings");
        assertThat(note.get("pinned").asBoolean()).isFalse();
        assertThat(note.get("authorId").asText()).isEqualTo(DevMemberCurrentStaff.DEV_USER_ID.toString());
        assertThat(note.get("authorName").asText()).isEqualTo(DevMemberCurrentStaff.DEV_USER_NAME);
        assertThat(note.get("createdAt").asText()).isEqualTo(note.get("updatedAt").asText());
        assertThat(response.getHeaders().getLocation()).hasToString(
                http.getRootUri() + notesPath(id) + "/" + note.get("id").asText());
    }

    @Test
    void listsPinnedFirstThenNewestFirst() {
        String id = registered(validRegisterBody()).get("id").asText();
        String first = addNote(id, "First", false);
        String pinned = addNote(id, "Pinned", true);
        String third = addNote(id, "Third", false);

        JsonNode page = get(notesPath(id)).getBody();

        assertThat(page.get("totalElements").asInt()).isEqualTo(3);
        assertThat(ids(page)).containsExactly(pinned, third, first);
    }

    @Test
    void pagesTheList() {
        String id = registered(validRegisterBody()).get("id").asText();
        for (int i = 0; i < 3; i++) {
            addNote(id, "Note " + i, false);
        }

        JsonNode page = get(notesPath(id) + "?page=1&size=2").getBody();

        assertThat(page.get("page").asInt()).isEqualTo(1);
        assertThat(page.get("size").asInt()).isEqualTo(2);
        assertThat(page.get("totalElements").asInt()).isEqualTo(3);
        assertThat(page.get("totalPages").asInt()).isEqualTo(2);
        assertThat(page.get("content")).hasSize(1);
        assertThat(page.get("content").get(0).get("body").asText()).isEqualTo("Note 0");
    }

    @Test
    void editsTheBodyAndPins() {
        String id = registered(validRegisterBody()).get("id").asText();
        String noteId = addNote(id, "Old text", false);

        ResponseEntity<JsonNode> edited = patch(notePath(id, noteId), Map.of("body", "New text"));
        assertThat(edited.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(edited.getBody().get("body").asText()).isEqualTo("New text");
        assertThat(edited.getBody().get("pinned").asBoolean()).isFalse();

        JsonNode pinned = patch(notePath(id, noteId), Map.of("pinned", true)).getBody();
        assertThat(pinned.get("pinned").asBoolean()).isTrue();
        assertThat(pinned.get("body").asText()).isEqualTo("New text");
        assertThat(pinned.get("updatedAt").asText()).isNotEqualTo(pinned.get("createdAt").asText());
    }

    @Test
    void deletesANote() {
        String id = registered(validRegisterBody()).get("id").asText();
        String noteId = addNote(id, "Temporary", false);

        ResponseEntity<JsonNode> response = delete(notePath(id, noteId));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(get(notesPath(id)).getBody().get("totalElements").asInt()).isZero();
        assertProblem(delete(notePath(id, noteId)), HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND");
    }

    @Test
    void atMostFiveNotesArePinned() {
        String id = registered(validRegisterBody()).get("id").asText();
        List<String> pinned = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            pinned.add(addNote(id, "Pinned " + i, true));
        }
        String unpinned = addNote(id, "Not pinned", false);

        assertProblem(post(notesPath(id), Map.of("body", "Sixth", "pinned", true)),
                HttpStatus.UNPROCESSABLE_ENTITY, "PIN_LIMIT_REACHED");
        assertProblem(patch(notePath(id, unpinned), Map.of("pinned", true)),
                HttpStatus.UNPROCESSABLE_ENTITY, "PIN_LIMIT_REACHED");

        // Re-pinning a pinned note is not a new pin, and unpinning frees a slot.
        assertThat(patch(notePath(id, pinned.get(0)), Map.of("pinned", true)).getStatusCode())
                .isEqualTo(HttpStatus.OK);
        patch(notePath(id, pinned.get(0)), Map.of("pinned", false));
        assertThat(patch(notePath(id, unpinned), Map.of("pinned", true)).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    @Test
    void validatesTheBody() {
        String id = registered(validRegisterBody()).get("id").asText();
        String noteId = addNote(id, "Text", false);

        assertThat(fieldErrors(assertProblem(post(notesPath(id), Map.of("body", "   ")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("body:REQUIRED");
        assertThat(fieldErrors(assertProblem(post(notesPath(id), Map.of("pinned", true)),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("body:REQUIRED");
        assertThat(fieldErrors(assertProblem(post(notesPath(id), Map.of("body", "x".repeat(2001))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("body:TOO_LONG");
        assertThat(post(notesPath(id), Map.of("body", "x".repeat(2000))).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);

        assertThat(fieldErrors(assertProblem(patch(notePath(id, noteId), Map.of("body", " ")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("body:REQUIRED");
        assertThat(fieldErrors(assertProblem(patch(notePath(id, noteId), Map.of("body", "x".repeat(2001))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED"))).containsExactly("body:TOO_LONG");
    }

    @Test
    void aNoteOfAnotherMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();
        String otherId = registered(validRegisterBody()).get("id").asText();
        String otherNote = addNote(otherId, "Someone else's", false);

        assertProblem(patch(notePath(id, otherNote), Map.of("body", "Hijack")),
                HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND");
        assertProblem(delete(notePath(id, otherNote)), HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND");
        assertProblem(delete(notePath(id, UUID.randomUUID().toString())),
                HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND");
        assertProblem(delete(notePath(id, "not-a-uuid")), HttpStatus.NOT_FOUND, "NOTE_NOT_FOUND");
    }

    @Test
    void anArchivedMembersNotesAreReadOnly() {
        String id = registered(validRegisterBody()).get("id").asText();
        String noteId = addNote(id, "Kept", false);
        post(MEMBERS + "/" + id + "/archive", null);

        assertThat(get(notesPath(id)).getBody().get("totalElements").asInt()).isEqualTo(1);
        assertProblem(post(notesPath(id), Map.of("body", "New")),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
        assertProblem(patch(notePath(id, noteId), Map.of("pinned", true)),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
        assertProblem(delete(notePath(id, noteId)), HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void anotherTenantsMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();
        String noteId = addNote(id, "Text", false);

        assertProblem(asPulse(HttpMethod.GET, notesPath(id), null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(asPulse(HttpMethod.POST, notesPath(id), Map.of("body", "New")),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(asPulse(HttpMethod.PATCH, notePath(id, noteId), Map.of("body", "Hijack")),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(asPulse(HttpMethod.DELETE, notePath(id, noteId), null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertThat(get(notesPath(id)).getBody().get("content").get(0).get("body").asText())
                .isEqualTo("Text");
        assertThat(jdbc.queryForList("SELECT tenant_id FROM member_note", UUID.class))
                .containsExactly(ATLAS);
    }

    private String addNote(String memberId, String body, boolean pinned) {
        Map<String, Object> request = new HashMap<>();
        request.put("body", body);
        request.put("pinned", pinned);
        ResponseEntity<JsonNode> response = post(notesPath(memberId), request);
        assertThat(response.getStatusCode()).as("add note: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody().get("id").asText();
    }

    private static List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("content").forEach(n -> ids.add(n.get("id").asText()));
        return ids;
    }

    private static String notesPath(String memberId) {
        return MEMBERS + "/" + memberId + "/notes";
    }

    private static String notePath(String memberId, String noteId) {
        return notesPath(memberId) + "/" + noteId;
    }
}
