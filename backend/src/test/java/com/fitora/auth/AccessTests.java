package com.fitora.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.RequestEntity;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.auth.api.Roles;
import com.fitora.auth.config.AuthProperties;
import com.fitora.auth.security.AuthPrincipal;
import com.fitora.auth.security.JwtService;
import com.fitora.common.api.TenantContext;

/** Roles, branches and gyms on real endpoints of other modules. */
class AccessTests extends AuthApiTestBase {

    @Autowired
    JwtService jwt;

    @Autowired
    AuthProperties properties;

    @Autowired
    Environment environment;

    private String atlas(String user) {
        return login(ATLAS, user + "@atlasfitness.lk").accessToken();
    }

    private String token(Roles role, UUID tenantId, UUID... branchIds) {
        return jwt.issue(new AuthPrincipal(UUID.randomUUID(), tenantId, role, List.of(branchIds)));
    }

    private static List<String> names(ResponseEntity<JsonNode> branches) {
        assertOk(branches);
        return branches.getBody().findValuesAsText("name");
    }

    @Test
    void everythingButHealthAndAuthNeedsAToken() {
        assertOk(get(null, "/api/v1/health"));
        for (String path : List.of(BRANCHES, MEMBERS, LEADS, TENANTS, AUTH + "/me",
                "/api/v1/me/profile", "/api/v1/no-such-thing")) {
            assertProblem(get(null, path), HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED");
            assertProblem(get("nonsense", path), HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED");
        }
    }

    @Test
    void anExpiredTokenIs401() {
        Instant earlier = Instant.now().minus(Duration.ofMinutes(16));
        String expired = new JwtService(properties, environment,
                Clock.fixed(earlier, ZoneOffset.UTC)).issue(new AuthPrincipal(
                        UUID.randomUUID(), ATLAS_ID, Roles.OWNER, List.of()));
        assertProblem(get(expired, BRANCHES), HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED");
    }

    @Test
    void rolesAreEnforced() {
        String owner = atlas("owner");
        String admin = login(null, "admin@fitora.lk").accessToken();
        String member = token(Roles.MEMBER, ATLAS_ID);

        assertOk(get(admin, TENANTS));
        assertProblem(get(owner, TENANTS), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(admin, MEMBERS, COLOMBO), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(admin, BRANCHES), HttpStatus.FORBIDDEN, "FORBIDDEN");

        assertProblem(get(owner, "/api/v1/me/profile"), HttpStatus.FORBIDDEN, "FORBIDDEN");
        // Nothing is there yet, but a member gets past security.
        assertProblem(get(member, "/api/v1/me/profile"), HttpStatus.NOT_FOUND, "NOT_FOUND");

        assertOk(get(owner, MEMBERS, COLOMBO));
        assertOk(get(atlas("reception"), MEMBERS, COLOMBO));
        assertProblem(get(atlas("trainer"), MEMBERS, COLOMBO), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(member, MEMBERS, COLOMBO), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(token(Roles.FINANCE, ATLAS_ID, COLOMBO), MEMBERS, COLOMBO),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(member, BRANCHES), HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void branchHeaderMustBeOneOfTheUsersBranches() {
        String receptionist = token(Roles.RECEPTIONIST, ATLAS_ID, COLOMBO);
        assertOk(get(receptionist, MEMBERS, COLOMBO));
        for (Object branch : List.of(NUGEGODA, KANDY, UUID.randomUUID(), "not-a-uuid")) {
            assertProblem(get(receptionist, MEMBERS, branch), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }

        String owner = atlas("owner");
        assertOk(get(owner, MEMBERS, COLOMBO));
        assertOk(get(owner, MEMBERS, NUGEGODA));
        assertProblem(get(owner, MEMBERS, KANDY), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(get(owner, LEADS, KANDY), HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void anOutdatedBranchHeaderDoesNotBlockTheSessionOrTheBranchList() {
        String pulse = login(PULSE, "owner@pulsestudio.lk").accessToken();
        assertOk(get(pulse, AUTH + "/me", COLOMBO));
        assertOk(get(pulse, "/api/v1/health", COLOMBO));
        assertThat(names(get(pulse, BRANCHES, COLOMBO))).containsExactly("Kandy");
        assertOk(get(login(null, "admin@fitora.lk").accessToken(), TENANTS, COLOMBO));
    }

    @Test
    void eachGymSeesOnlyItsOwnData() {
        String atlas = atlas("owner");
        String pulse = login(PULSE, "owner@pulsestudio.lk").accessToken();
        assertThat(names(get(atlas, BRANCHES))).containsExactly("Colombo", "Nugegoda");
        assertThat(names(get(pulse, BRANCHES))).containsExactly("Kandy");

        HttpHeaders headers = bearer(atlas, COLOMBO);
        ResponseEntity<JsonNode> lead = send(HttpMethod.POST, LEADS, Map.of(
                "firstName", "Nimali", "lastName", "Perera", "phone", "+94775550001",
                "source", "WALK_IN"), headers);
        assertThat(lead.getStatusCode()).as("%s", lead.getBody()).isEqualTo(HttpStatus.CREATED);
        String path = LEADS + "/" + lead.getBody().path("id").asText();
        assertOk(get(atlas, path));
        assertProblem(get(pulse, path), HttpStatus.NOT_FOUND, "LEAD_NOT_FOUND");
        jdbc.execute("TRUNCATE lead CASCADE");
        assertThat(TenantContext.currentTenantId()).isEmpty();
    }

    /** The tenant and CRM modules still read these headers; a client must not control them. */
    @Test
    void devHeadersFromTheClientAreIgnored() {
        HttpHeaders headers = bearer(token(Roles.RECEPTIONIST, ATLAS_ID, COLOMBO), null);
        headers.set("X-Dev-Role", "OWNER");
        headers.set("x-dev-tenant-id", PULSE_ID.toString());
        headers.set("X-DEV-BRANCH-IDS", KANDY.toString());
        assertThat(names(send(HttpMethod.GET, BRANCHES, null, headers))).containsExactly("Colombo");
        assertProblem(send(HttpMethod.POST, BRANCHES, Map.of(), headers),
                HttpStatus.FORBIDDEN, "FORBIDDEN");

        HttpHeaders anonymous = new HttpHeaders();
        anonymous.set("X-Dev-Role", "SUPER_ADMIN");
        assertProblem(send(HttpMethod.GET, TENANTS, null, anonymous), HttpStatus.UNAUTHORIZED,
                "UNAUTHENTICATED");
    }

    @Test
    void onlyTheFrontendOriginMayCallFromABrowser() {
        assertThat(preflight("http://localhost:5173").getHeaders())
                .containsEntry("Access-Control-Allow-Origin", List.of("http://localhost:5173"))
                .containsEntry("Access-Control-Allow-Credentials", List.of("true"));
        assertThat(preflight("https://evil.example").getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    private ResponseEntity<String> preflight(String origin) {
        return http.exchange(RequestEntity
                .options(URI.create(http.getRootUri() + MEMBERS))
                .header("Origin", origin)
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "authorization,x-branch-id")
                .build(), String.class);
    }
}
