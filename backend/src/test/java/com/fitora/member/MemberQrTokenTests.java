package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code POST /api/v1/members/{id}/qr-token}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberQrTokenTests extends MemberApiTestBase {

    @Test
    void regeneratesARandomUrlSafeToken() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        String old = member.get("qrToken").asText();

        ResponseEntity<JsonNode> response = post(qrPath(id), null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String token = response.getBody().get("qrToken").asText();
        assertThat(response.getBody().size()).isEqualTo(1);
        assertThat(token).isNotEqualTo(old).matches("[A-Za-z0-9_-]{43,}");
        assertThat(token).doesNotContain(id.replace("-", ""));

        JsonNode profile = get(MEMBERS + "/" + id).getBody();
        assertThat(profile.get("qrToken").asText()).isEqualTo(token);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM member WHERE qr_token = ?",
                Integer.class, old)).isZero();
    }

    @Test
    void eachRegenerationGivesANewToken() {
        String id = registered(validRegisterBody()).get("id").asText();

        String first = post(qrPath(id), null).getBody().get("qrToken").asText();
        String second = post(qrPath(id), null).getBody().get("qrToken").asText();

        assertThat(second).isNotEqualTo(first);
    }

    @Test
    void refusesAnArchivedMember() {
        String id = registered(validRegisterBody()).get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(post(qrPath(id), null), HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void anUnknownMemberIsNotFound() {
        assertProblem(post(qrPath(UUID.randomUUID().toString()), null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void anotherTenantsMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(asPulse(HttpMethod.POST, qrPath(id), null),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    private static String qrPath(String id) {
        return MEMBERS + "/" + id + "/qr-token";
    }
}
