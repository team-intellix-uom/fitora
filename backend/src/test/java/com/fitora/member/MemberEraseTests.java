package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.NotFoundException;
import com.fitora.common.api.StorageService;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberRuleException;
import com.fitora.tenant.support.DevCurrentCaller;

/** {@code POST /api/v1/members/{id}/erase}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberEraseTests extends MemberApiTestBase {

    /** Response fields that are null afterwards. */
    private static final String[] CLEARED = {"preferredName", "phone", "email", "photoUrl",
            "dateOfBirth", "address", "idType", "idNumber", "archiveReason", "assignedTrainerId"};

    @Autowired
    StorageService storage;

    @Autowired
    MemberApi api;

    @Test
    void anOwnerErasesAnArchivedMember() {
        JsonNode member = archived(validRegisterBody());
        String id = member.get("id").asText();

        ResponseEntity<JsonNode> response = post(erasePath(id), null);

        assertThat(response.getStatusCode()).as("%s", response.getBody()).isEqualTo(HttpStatus.OK);
        JsonNode erased = response.getBody();
        assertThat(erased.get("status").asText()).isEqualTo("ERASED");
        assertThat(erased.get("erasedAt").isNull()).isFalse();
        assertThat(erased.get("firstName").asText()).isEqualTo("Erased");
        assertThat(erased.get("lastName").asText()).isEqualTo("member");
        // What other modules' history refers to stays.
        for (String kept : List.of("id", "memberNumber", "homeBranchId", "joinedOn")) {
            assertThat(erased.get(kept)).as(kept).isEqualTo(member.get(kept));
        }
        for (String cleared : CLEARED) {
            assertThat(erased.get(cleared).isNull()).as(cleared).isTrue();
        }
        assertThat(erased.get("portalAccess").asText()).isEqualTo("NONE");
        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(erased);
        assertThat(api.getSummary(UUID.fromString(id))).hasValueSatisfying(summary -> {
            assertThat(summary.status()).isEqualTo(MemberApiStatus.ERASED);
            assertThat(summary.fullName()).isEqualTo("Erased member");
        });
        // Listed only when asked for.
        assertThat(get(MEMBERS).getBody().get("totalElements").asInt()).isZero();
        assertThat(get(MEMBERS + "?status=ERASED").getBody().get("totalElements").asInt()).isOne();
    }

    @Test
    void thePersonalDataIsReallyGone() {
        Map<String, Object> body = validRegisterBody();
        body.put("preferredName", "Nim");
        JsonNode member = registered(body);
        UUID id = UUID.fromString(member.get("id").asText());
        post(MEMBERS + "/" + id + "/notes", Map.of("body", "Private note"));
        put(MEMBERS + "/" + id + "/trainer", Map.of("trainerId", UUID.randomUUID()));
        String photoKey = storage.store("member", "image/png", new ByteArrayInputStream(
                new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A})).key();
        jdbc.update("UPDATE member SET photo_key = ?, portal_user_id = ?, portal_access = 'ACTIVE' "
                + "WHERE id = ?", photoKey, UUID.randomUUID(), id);
        post(MEMBERS + "/" + id + "/archive", Map.of("reason", "Moved to Kandy"));
        assertThat(storage.load(photoKey).exists()).isTrue();
        JsonNode other = registered(validRegisterBody());
        UUID otherId = UUID.fromString(other.get("id").asText());
        post(MEMBERS + "/" + otherId + "/notes", Map.of("body", "Someone else's"));

        assertThat(post(erasePath(id.toString()), null).getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM member WHERE id = ?", id);
        assertThat(row).containsEntry("first_name", "Erased").containsEntry("last_name", "member")
                .containsEntry("member_number", member.get("memberNumber").asText())
                .containsEntry("portal_access", "NONE")
                // The demo owner, who made the request.
                .containsEntry("erased_by", owner());
        for (String column : List.of("preferred_name", "date_of_birth", "phone", "email",
                "address_line1", "address_line2", "address_city", "address_postal_code", "id_type",
                "id_number", "photo_key", "archive_reason", "assigned_trainer_id",
                "portal_user_id")) {
            assertThat(row.get(column)).as(column).isNull();
        }
        assertThat(row.get("erased_at")).isNotNull();
        assertThat(row.get("qr_token")).isNotEqualTo(member.get("qrToken").asText());
        assertThat(api.findByQrToken(member.get("qrToken").asText())).isEmpty();
        for (String table : List.of("member_emergency_contact", "member_health_warning",
                "member_note")) {
            assertThat(count(table, id)).as(table).isZero();
            assertThat(count(table, otherId)).as("another member's %s", table).isOne();
        }
        assertThatThrownBy(() -> storage.load(photoKey)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void onlyAnOwnerMayErase() {
        JsonNode member = archived(validRegisterBody());
        String id = member.get("id").asText();

        for (String role : List.of("RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER")) {
            assertProblem(eraseAs(role, id), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }

        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(member);
    }

    @Test
    void anotherGymsMemberIsNotFound() {
        JsonNode member = archived(validRegisterBody());
        String id = member.get("id").asText();

        assertProblem(asPulse(HttpMethod.POST, erasePath(id), null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");

        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(member);
    }

    @Test
    void anActiveMemberMustBeArchivedFirst() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();

        JsonNode problem = assertProblem(post(erasePath(id), null),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_NOT_ARCHIVED");

        assertThat(problem.get("detail").asText())
                .isEqualTo("Archive the member before erasing their personal data");
        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(member);
    }

    @Test
    void anErasedMemberCannotBeChangedAgain() {
        JsonNode member = archived(validRegisterBody());
        String id = member.get("id").asText();
        JsonNode erased = post(erasePath(id), null).getBody();
        Map<String, Object> update = updateBodyFrom(member);
        update.put("status", "ACTIVE");

        Map<String, Function<String, ResponseEntity<JsonNode>>> writes = Map.of(
                "erase", p -> post(p + "/erase", null),
                "restore", p -> post(p + "/restore", null),
                "archive", p -> post(p + "/archive", null),
                "update", p -> put(p, update),
                "emergency contacts", p -> put(p + "/emergency-contacts", List.of(Map.of(
                        "name", "Ravi", "relationship", "Brother", "phone", "+94713334445"))),
                "health warnings", p -> put(p + "/health-warnings", List.of()),
                "trainer", p -> put(p + "/trainer", Map.of("trainerId", UUID.randomUUID())),
                "qr token", p -> post(p + "/qr-token", null),
                "add note", p -> post(p + "/notes", Map.of("body", "New")));
        writes.forEach((name, write) -> assertThat(write.apply(MEMBERS + "/" + id))
                .as(name)
                .satisfies(r -> assertProblem(r, HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ERASED")));
        assertThatThrownBy(() -> api.assignTrainer(UUID.fromString(id), null))
                .isInstanceOfSatisfying(MemberRuleException.class,
                        e -> assertThat(e.getCode()).isEqualTo("MEMBER_ERASED"));

        assertThat(get(MEMBERS + "/" + id).getBody()).isEqualTo(erased);
    }

    @Test
    void anUpdateCannotSetTheErasedStatus() {
        JsonNode member = registered(validRegisterBody());
        Map<String, Object> update = updateBodyFrom(member);
        update.put("status", "ERASED");

        JsonNode problem = assertProblem(put(MEMBERS + "/" + member.get("id").asText(), update),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("status:INVALID_STATUS");
    }

    @Test
    void theSamePersonCanRegisterAgain() {
        Map<String, Object> body = validRegisterBody();

        // Twice, so two erased members and a new one share the NIC and phone.
        for (int i = 0; i < 2; i++) {
            String id = archived(body).get("id").asText();
            assertThat(post(erasePath(id), null).getStatusCode()).isEqualTo(HttpStatus.OK);
        }

        JsonNode again = registered(body);
        assertThat(again.get("memberNumber").asText()).isEqualTo("MEM-000003");
        assertThat(again.get("idNumber").asText()).isEqualTo(body.get("idNumber"));
        assertThat(again.get("phone").asText()).isEqualTo(body.get("phone"));
    }

    private static String erasePath(String id) {
        return MEMBERS + "/" + id + "/erase";
    }

    private JsonNode archived(Map<String, Object> body) {
        String id = registered(body).get("id").asText();
        ResponseEntity<JsonNode> response = post(MEMBERS + "/" + id + "/archive",
                Map.of("reason", "Moved abroad"));
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private ResponseEntity<JsonNode> eraseAs(String role, String id) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(DevCurrentCaller.ROLE_HEADER, role);
        return http.exchange(URI.create(http.getRootUri() + erasePath(id)), HttpMethod.POST,
                new HttpEntity<>(headers), JsonNode.class);
    }

    private UUID owner() {
        return jdbc.queryForObject("SELECT id FROM users WHERE tenant_id = ? AND role = 'OWNER'",
                UUID.class, ATLAS);
    }

    private int count(String table, UUID memberId) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table + " WHERE member_id = ?",
                Integer.class, memberId);
    }
}
