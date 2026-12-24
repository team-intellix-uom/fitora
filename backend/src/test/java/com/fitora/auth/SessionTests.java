package com.fitora.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code /auth/login}, {@code /refresh}, {@code /logout} and {@code /me}. */
class SessionTests extends AuthApiTestBase {

    private static final String OWNER = "owner@atlasfitness.lk";

    // ---- Login

    @Test
    void signsInAndDescribesTheUser() {
        ResponseEntity<JsonNode> response = tryLogin(" Atlas-Fitness ", " Reception@AtlasFitness.LK ",
                PASSWORD);

        assertOk(response);
        assertThat(response.getBody().path("expiresIn").asInt()).isEqualTo(900);
        JsonNode user = response.getBody().path("user");
        assertThat(user.path("id").asText()).isEqualTo("00000000-0000-0000-0000-000000000003");
        assertThat(user.path("email").asText()).isEqualTo("reception@atlasfitness.lk");
        assertThat(user.path("fullName").asText()).isEqualTo("Dilini Fernando");
        assertThat(user.path("role").asText()).isEqualTo("RECEPTIONIST");
        assertThat(user.path("tenantId").asText()).isEqualTo(ATLAS_ID.toString());
        assertThat(user.path("tenantName").asText()).isEqualTo("Atlas Fitness");
        assertThat(user.path("branchIds")).hasSize(2);
        assertThat(user.get("memberId").isNull()).isTrue();
        assertThat(user.path("emailVerified").asBoolean()).isTrue();
        assertThat(refreshCookie(response)).contains("HttpOnly", "SameSite=Strict",
                "Path=/api/v1/auth", "Max-Age=604800");

        JsonNode me = get(session(response).accessToken(), AUTH + "/me").getBody();
        assertThat(me).isEqualTo(user);
        assertThat(jdbc.queryForObject("SELECT last_login_at IS NOT NULL FROM users WHERE email = ?"
                + " AND tenant_id = ?", Boolean.class, "reception@atlasfitness.lk", ATLAS_ID))
                .isTrue();
    }

    @Test
    void aSuperAdminSignsInWithoutAGym() {
        ResponseEntity<JsonNode> response = tryLogin(null, "admin@fitora.lk", PASSWORD);
        assertOk(response);
        JsonNode user = response.getBody().path("user");
        assertThat(user.path("role").asText()).isEqualTo("SUPER_ADMIN");
        assertThat(user.get("tenantId").isNull()).isTrue();
        assertThat(user.get("tenantName").isNull()).isTrue();
        assertOk(get(session(response).accessToken(), AUTH + "/me"));

        assertProblem(tryLogin(ATLAS, "admin@fitora.lk", PASSWORD), HttpStatus.UNAUTHORIZED,
                "INVALID_CREDENTIALS");
        assertProblem(tryLogin(null, OWNER, PASSWORD), HttpStatus.UNAUTHORIZED,
                "INVALID_CREDENTIALS");
    }

    @Test
    void wrongGymEmailOrPasswordAnswerTheSame() {
        JsonNode password = assertProblem(tryLogin(ATLAS, OWNER, "Password2"),
                HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        JsonNode email = assertProblem(tryLogin(ATLAS, "nobody@atlasfitness.lk", PASSWORD),
                HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        JsonNode gym = assertProblem(tryLogin("no-such-gym", OWNER, PASSWORD),
                HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        JsonNode otherGym = assertProblem(tryLogin(PULSE, OWNER, PASSWORD),
                HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        assertThat(List.of(email, gym, otherGym)).containsOnly(password);
    }

    @Test
    void missingFieldsAre400() {
        JsonNode body = assertProblem(send(HttpMethod.POST, AUTH + "/login",
                Map.of("tenantSlug", ATLAS, "email", " "), new HttpHeaders()),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(body.path("fieldErrors").findValuesAsText("field"))
                .containsExactly("email", "password");
    }

    @Test
    void fiveWrongPasswordsLockTheAccount() {
        for (int i = 0; i < 4; i++) {
            assertProblem(tryLogin(ATLAS, OWNER, "Password2"), HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS");
        }
        JsonNode locked = assertProblem(tryLogin(ATLAS, OWNER, "Password2"), HttpStatus.LOCKED,
                "ACCOUNT_LOCKED");
        assertThat(Instant.parse(locked.path("lockedUntil").asText()))
                .isBetween(Instant.now().plus(Duration.ofMinutes(14)),
                        Instant.now().plus(Duration.ofMinutes(15)));
        assertProblem(tryLogin(ATLAS, OWNER, PASSWORD), HttpStatus.LOCKED, "ACCOUNT_LOCKED");

        jdbc.update("UPDATE users SET locked_until = now() - interval '1 second' WHERE email = ?",
                OWNER);
        login(ATLAS, OWNER);
    }

    @Test
    void aDisabledUserIsBlocked() {
        Session session = login(ATLAS, OWNER);
        jdbc.update("UPDATE users SET enabled = FALSE WHERE email = ?", OWNER);

        assertProblem(tryLogin(ATLAS, OWNER, PASSWORD), HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED");
        assertProblem(tryLogin(ATLAS, OWNER, "Password2"), HttpStatus.UNAUTHORIZED,
                "INVALID_CREDENTIALS");
        assertProblem(get(session.accessToken(), AUTH + "/me"), HttpStatus.UNAUTHORIZED,
                "UNAUTHENTICATED");
        assertProblem(refresh(session.refreshToken()), HttpStatus.FORBIDDEN, "ACCOUNT_DISABLED");
    }

    @Test
    void aSuspendedGymIsBlockedAndItsSessionsEnd() {
        Session pulse = login(PULSE, "owner@pulsestudio.lk");
        Session atlas = login(ATLAS, OWNER);
        Session admin = login(null, "admin@fitora.lk");

        assertOk(send(HttpMethod.PATCH, TENANTS + "/" + PULSE_ID + "/status",
                Map.of("action", "SUSPEND", "reason", "Unpaid"),
                bearer(admin.accessToken(), null)));

        assertProblem(tryLogin(PULSE, "owner@pulsestudio.lk", PASSWORD), HttpStatus.FORBIDDEN,
                "TENANT_NOT_OPERATIONAL");
        assertProblem(refresh(pulse.refreshToken()), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        assertOk(refresh(atlas.refreshToken()));
    }

    @Test
    void refreshRechecksTheGym() {
        Session session = login(ATLAS, OWNER);
        jdbc.update("UPDATE tenant SET status = 'CANCELLED' WHERE id = ?", ATLAS_ID);
        assertProblem(refresh(session.refreshToken()), HttpStatus.FORBIDDEN,
                "TENANT_NOT_OPERATIONAL");
    }

    // ---- Refresh and logout

    @Test
    void refreshRotatesTheToken() {
        Session first = login(ATLAS, OWNER);
        ResponseEntity<JsonNode> response = refresh(first.refreshToken());
        Session second = session(response);

        assertThat(second.refreshToken()).isNotEqualTo(first.refreshToken());
        assertThat(response.getBody().path("user").path("email").asText()).isEqualTo(OWNER);
        assertOk(get(second.accessToken(), AUTH + "/me"));
        assertOk(refresh(second.refreshToken()));
        assertThat(jdbc.queryForList("SELECT token_hash FROM refresh_tokens", String.class))
                .hasSize(3).doesNotContain(first.refreshToken(), second.refreshToken());
    }

    @Test
    void reusingATokenEndsThatSessionOnly() {
        Session other = login(ATLAS, OWNER);
        Session first = login(ATLAS, OWNER);
        Session second = session(refresh(first.refreshToken()));

        ResponseEntity<JsonNode> reused = refresh(first.refreshToken());
        assertProblem(reused, HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        assertThat(refreshCookie(reused)).contains("Max-Age=0");
        assertProblem(refresh(second.refreshToken()), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        assertOk(refresh(other.refreshToken()));
    }

    @Test
    void missingUnknownAndExpiredRefreshTokensAre401() {
        assertProblem(refresh(null), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        assertProblem(refresh("made-up"), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        Session session = login(null, "admin@fitora.lk");
        jdbc.update("UPDATE refresh_tokens SET expires_at = now() - interval '1 second'");
        assertProblem(refresh(session.refreshToken()), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
    }

    @Test
    void logoutEndsTheSessionAndCanBeRepeated() {
        Session session = login(ATLAS, OWNER);
        for (int i = 0; i < 2; i++) {
            // An expired or broken access token doesn't get in the way.
            HttpHeaders headers = bearer("expired", KANDY);
            headers.set(HttpHeaders.COOKIE, "fitora_refresh=" + session.refreshToken());
            ResponseEntity<JsonNode> response =
                    send(HttpMethod.POST, AUTH + "/logout", null, headers);
            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
            assertThat(refreshCookie(response)).contains("fitora_refresh=;", "Max-Age=0",
                    "Path=/api/v1/auth");
        }
        assertProblem(refresh(session.refreshToken()), HttpStatus.UNAUTHORIZED, "REFRESH_INVALID");
        assertThat(send(HttpMethod.POST, AUTH + "/logout", null, new HttpHeaders())
                .getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }
}
