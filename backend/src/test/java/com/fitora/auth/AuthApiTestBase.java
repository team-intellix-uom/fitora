package com.fitora.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.auth.support.DevUserSeeder;
import com.fitora.tenant.support.DevTenantSeeder;

/**
 * The whole app with its real security (no dev callers) and the {@code dev} seed: Atlas Fitness
 * (Colombo, Nugegoda) and Pulse Studio (Kandy) with their demo accounts. One PostgreSQL 16 for all
 * auth tests; skipped when Docker is unavailable.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
        properties = "fitora.test.dev-callers=false")
@ActiveProfiles("dev")
@Testcontainers(disabledWithoutDocker = true)
abstract class AuthApiTestBase {

    static final String AUTH = "/api/v1/auth";
    static final String BRANCHES = "/api/v1/branches";
    static final String MEMBERS = "/api/v1/members";
    static final String LEADS = "/api/v1/leads";
    static final String TENANTS = "/api/v1/platform/tenants";
    static final String ATLAS = "atlas-fitness";
    static final String PULSE = "pulse-studio";
    static final String PASSWORD = "Password1";
    static final UUID ATLAS_ID = DevTenantSeeder.ATLAS_TENANT_ID;
    static final UUID PULSE_ID = DevTenantSeeder.PULSE_TENANT_ID;
    static final UUID COLOMBO = DevTenantSeeder.ATLAS_COLOMBO_BRANCH_ID;
    static final UUID NUGEGODA = DevTenantSeeder.ATLAS_NUGEGODA_BRANCH_ID;
    static final UUID KANDY = DevTenantSeeder.PULSE_KANDY_BRANCH_ID;

    /** Started once, shared by the cached application context of every auth test class. */
    @ServiceConnection
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    static {
        if (DockerClientFactory.instance().isDockerAvailable()) {
            postgres.start();
        }
    }

    @Autowired
    TestRestTemplate http;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    DevTenantSeeder gyms;

    @Autowired
    DevUserSeeder accounts;

    @BeforeEach
    void reset() {
        jdbc.execute("TRUNCATE member, refresh_tokens CASCADE");
        jdbc.update("UPDATE tenant SET status = 'ACTIVE'");
        jdbc.update("DELETE FROM users WHERE email LIKE 'test-%'");
        jdbc.update("UPDATE users SET enabled = TRUE, failed_login_count = 0, locked_until = NULL");
        // Can send PATCH and keeps no cookies: tests pass the refresh cookie themselves.
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    /** A signed-in user: what the browser would hold. */
    record Session(String accessToken, String refreshToken) {
    }

    ResponseEntity<JsonNode> tryLogin(String slug, String email, String password) {
        Map<String, Object> body = new LinkedHashMap<>();
        if (slug != null) {
            body.put("tenantSlug", slug);
        }
        body.put("email", email);
        body.put("password", password);
        return send(HttpMethod.POST, AUTH + "/login", body, new HttpHeaders());
    }

    Session login(String slug, String email) {
        return session(tryLogin(slug, email, PASSWORD));
    }

    static Session session(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.OK);
        return new Session(response.getBody().path("accessToken").asText(),
                refreshCookie(response).split(";")[0].substring("fitora_refresh=".length()));
    }

    static String refreshCookie(ResponseEntity<?> response) {
        List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertThat(cookies).hasSize(1);
        assertThat(cookies.get(0)).startsWith("fitora_refresh=");
        return cookies.get(0);
    }

    ResponseEntity<JsonNode> refresh(String refreshToken) {
        HttpHeaders headers = new HttpHeaders();
        if (refreshToken != null) {
            headers.set(HttpHeaders.COOKIE, "fitora_refresh=" + refreshToken);
        }
        return send(HttpMethod.POST, AUTH + "/refresh", null, headers);
    }

    ResponseEntity<JsonNode> get(String accessToken, String path) {
        return get(accessToken, path, null);
    }

    ResponseEntity<JsonNode> get(String accessToken, String path, Object branchId) {
        return send(HttpMethod.GET, path, null, bearer(accessToken, branchId));
    }

    static HttpHeaders bearer(String accessToken, Object branchId) {
        HttpHeaders headers = new HttpHeaders();
        if (accessToken != null) {
            headers.setBearerAuth(accessToken);
        }
        if (branchId != null) {
            headers.set("X-Branch-Id", branchId.toString());
        }
        return headers;
    }

    ResponseEntity<JsonNode> send(HttpMethod method, String path, Object body,
            HttpHeaders headers) {
        if (body != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        return http.exchange(URI.create(http.getRootUri() + path), method,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    static JsonNode assertProblem(ResponseEntity<JsonNode> response, HttpStatus status,
            String code) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody()).isEqualTo(status);
        assertThat(response.getHeaders().getContentType()).isNotNull()
                .matches(type -> type.isCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        assertThat(response.getBody().path("code").asText()).isEqualTo(code);
        return response.getBody();
    }

    static void assertOk(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.OK);
    }
}
