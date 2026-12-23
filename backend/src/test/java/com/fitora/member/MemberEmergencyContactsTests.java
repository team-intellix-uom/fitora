package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code PUT /api/v1/members/{id}/emergency-contacts}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberEmergencyContactsTests extends MemberApiTestBase {

    @Test
    void replacesTheListKeepingRowsNamedById() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        String keptId = member.get("emergencyContacts").get(0).get("id").asText();

        ResponseEntity<JsonNode> response = put(contactsPath(id), List.of(
                contact(null, "Sunil Perera", "Father", "+94712223334", null),
                contact(keptId, " Kamala Perera ", "Mother", " +94711234567 ", "+94112345678")));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode list = response.getBody();
        assertThat(list).hasSize(2);
        assertThat(list.get(0).get("name").asText()).isEqualTo("Sunil Perera");
        assertThat(list.get(0).get("id").asText()).isNotEqualTo(keptId);
        assertThat(list.get(1).get("id").asText()).isEqualTo(keptId);
        assertThat(list.get(1).get("name").asText()).isEqualTo("Kamala Perera");
        assertThat(list.get(1).get("phone").asText()).isEqualTo("+94711234567");
        assertThat(list.get(1).get("alternatePhone").asText()).isEqualTo("+94112345678");

        JsonNode profile = get(MEMBERS + "/" + id).getBody();
        assertThat(profile.get("emergencyContacts")).isEqualTo(list);
        assertThat(profile.get("updatedAt").asText()).isNotEqualTo(member.get("updatedAt").asText());
    }

    @Test
    void dropsContactsLeftOutAndTreatsAnUnknownIdAsNew() {
        String id = registered(validRegisterBody()).get("id").asText();
        String unknown = UUID.randomUUID().toString();

        JsonNode list = put(contactsPath(id),
                List.of(contact(unknown, "Ravi Silva", "Brother", "+94713334445", null))).getBody();

        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("id").asText()).isNotEqualTo(unknown);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM member_emergency_contact WHERE member_id = ?::uuid",
                Integer.class, id)).isEqualTo(1);
    }

    @Test
    void requiresAtLeastOneContact() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(put(contactsPath(id), List.of()),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("emergencyContacts:MIN_ONE");
    }

    @Test
    void allowsAtMostFiveContacts() {
        String id = registered(validRegisterBody()).get("id").asText();
        List<Object> six = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            six.add(contact(null, "Contact " + i, "Friend", "+9471000000" + i, null));
        }

        assertThat(put(contactsPath(id), six.subList(0, 5)).getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode problem = assertProblem(put(contactsPath(id), six),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("emergencyContacts:TOO_MANY");
    }

    @Test
    void reportsItemErrorsWithTheirPaths() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(put(contactsPath(id), List.of(
                        contact(null, "Kamala Perera", "Mother", "+94711234567", null),
                        contact(null, "  ", "x".repeat(61), "0771234567", "12"))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "emergencyContacts[1].name:REQUIRED",
                "emergencyContacts[1].relationship:TOO_LONG",
                "emergencyContacts[1].phone:INVALID_PHONE",
                "emergencyContacts[1].alternatePhone:INVALID_PHONE");
    }

    @Test
    void rejectsABodyThatIsNotAList() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(put(contactsPath(id), Map.of("name", "Kamala")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
    }

    @Test
    void refusesAnArchivedMember() {
        String id = registered(validRegisterBody()).get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(put(contactsPath(id),
                        List.of(contact(null, "Ravi Silva", "Brother", "+94713334445", null))),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void anotherTenantsMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(asPulse(HttpMethod.PUT, contactsPath(id),
                        List.of(contact(null, "Ravi Silva", "Brother", "+94713334445", null))),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    private static String contactsPath(String id) {
        return MEMBERS + "/" + id + "/emergency-contacts";
    }

    private static Map<String, Object> contact(String id, String name, String relationship,
            String phone, String alternatePhone) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("id", id);
        c.put("name", name);
        c.put("relationship", relationship);
        c.put("phone", phone);
        c.put("alternatePhone", alternatePhone);
        return c;
    }
}
