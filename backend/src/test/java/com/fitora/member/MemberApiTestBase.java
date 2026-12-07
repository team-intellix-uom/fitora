package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.support.MemberBranchDirectory;

/**
 * Boots the whole app against one PostgreSQL 16 shared by all member API tests (started once, so
 * the cached Spring context keeps a live database). Skipped when Docker is unavailable.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Testcontainers(disabledWithoutDocker = true)
abstract class MemberApiTestBase {

    static final String MEMBERS = "/api/v1/members";
    static final UUID MAIN_BRANCH = MemberBranchDirectory.DEV_MAIN_BRANCH_ID;
    static final UUID OTHER_BRANCH = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    static final UUID OTHER_TENANT = UUID.fromString("00000000-0000-0000-0000-0000000000ff");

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
    Clock clock;

    @Autowired
    ZoneId zone;

    private int idCounter;

    @BeforeEach
    void cleanMembers() {
        jdbc.execute("TRUNCATE member CASCADE");
    }

    /** A valid register body with a fresh NIC; tweak it with {@code put}. */
    Map<String, Object> validRegisterBody() {
        idCounter++;
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("firstName", "Nimal");
        body.put("lastName", "Perera");
        body.put("preferredName", null);
        body.put("gender", "MALE");
        body.put("dateOfBirth", "1994-03-12");
        body.put("phone", "+94771234567");
        body.put("email", "nimal@example.com");
        body.put("address", new LinkedHashMap<>(Map.of(
                "line1", "12 Galle Rd", "city", "Colombo 03", "postalCode", "00300")));
        body.put("idType", "NIC");
        body.put("idNumber", "%012d".formatted(199400000000L + idCounter));
        body.put("emergencyContacts", new ArrayList<>(List.of(new LinkedHashMap<>(Map.of(
                "name", "Kamala Perera", "relationship", "Mother", "phone", "+94711234567")))));
        body.put("healthWarnings", new ArrayList<>(List.of(new LinkedHashMap<>(Map.of(
                "condition", "Asthma", "severity", "MEDIUM", "notes", "Carries an inhaler",
                "active", true)))));
        body.put("createPortalAccess", false);
        return body;
    }

    /** The update body that keeps everything a profile response already has. */
    static Map<String, Object> updateBodyFrom(JsonNode member) {
        Map<String, Object> body = new LinkedHashMap<>();
        for (String field : List.of("firstName", "lastName", "preferredName", "gender", "dateOfBirth",
                "phone", "email", "idType", "idNumber", "homeBranchId", "joinedOn", "status")) {
            body.put(field, member.get(field).isNull() ? null : member.get(field).asText());
        }
        JsonNode a = member.get("address");
        Map<String, Object> address = new LinkedHashMap<>();
        for (String field : List.of("line1", "line2", "city", "postalCode")) {
            address.put(field, a.get(field).isNull() ? null : a.get(field).asText());
        }
        body.put("address", address);
        return body;
    }

    /**
     * Sends {@code path} exactly as written (already URL-encoded), not as a URI template, so a
     * query like {@code search=%2B9477…} isn't encoded twice.
     */
    ResponseEntity<JsonNode> call(HttpMethod method, String path, Object body, UUID branchId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (branchId != null) {
            headers.set("X-Branch-Id", branchId.toString());
        }
        URI uri = URI.create(http.getRootUri() + path);
        return http.exchange(uri, method, new HttpEntity<>(body, headers), JsonNode.class);
    }

    ResponseEntity<JsonNode> register(Map<String, Object> body) {
        return call(HttpMethod.POST, MEMBERS, body, MAIN_BRANCH);
    }

    /** Registers and returns the created member, failing the test if it wasn't 201. */
    JsonNode registered(Map<String, Object> body) {
        ResponseEntity<JsonNode> response = register(body);
        assertThat(response.getStatusCode()).as("register: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    ResponseEntity<JsonNode> get(String path) {
        return call(HttpMethod.GET, path, null, MAIN_BRANCH);
    }

    ResponseEntity<JsonNode> post(String path, Object body) {
        return call(HttpMethod.POST, path, body, MAIN_BRANCH);
    }

    ResponseEntity<JsonNode> put(String path, Object body) {
        return call(HttpMethod.PUT, path, body, MAIN_BRANCH);
    }

    /**
     * PATCH through the JDK HTTP client: the default {@code HttpURLConnection} can't send PATCH,
     * and Apache HttpClient isn't on the classpath.
     */
    ResponseEntity<JsonNode> patch(String path, Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Branch-Id", MAIN_BRANCH.toString());
        TestRestTemplate jdkHttp = new TestRestTemplate(
                new RestTemplateBuilder().requestFactory(JdkClientHttpRequestFactory.class));
        return jdkHttp.exchange(URI.create(http.getRootUri() + path), HttpMethod.PATCH,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    ResponseEntity<JsonNode> delete(String path) {
        return call(HttpMethod.DELETE, path, null, MAIN_BRANCH);
    }

    /** Moves a member and its child rows to another tenant, as if another gym had registered it. */
    void moveToOtherTenant(String memberId) {
        UUID id = UUID.fromString(memberId);
        jdbc.update("UPDATE member SET tenant_id = ? WHERE id = ?", OTHER_TENANT, id);
        jdbc.update("UPDATE member_emergency_contact SET tenant_id = ? WHERE member_id = ?", OTHER_TENANT, id);
        jdbc.update("UPDATE member_health_warning SET tenant_id = ? WHERE member_id = ?", OTHER_TENANT, id);
        jdbc.update("UPDATE member_note SET tenant_id = ? WHERE member_id = ?", OTHER_TENANT, id);
    }

    LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    /** Asserts a ProblemDetail response with this status and code, and returns its body. */
    static JsonNode assertProblem(ResponseEntity<JsonNode> response, HttpStatus status, String code) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody()).isEqualTo(status);
        assertThat(response.getHeaders().getContentType())
                .isNotNull()
                .matches(type -> type.isCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        JsonNode body = response.getBody();
        assertThat(body.path("code").asText()).isEqualTo(code);
        assertThat(body.path("status").asInt()).isEqualTo(status.value());
        return body;
    }

    /** {@code fieldErrors} as {@code "field:code"} strings. */
    static Set<String> fieldErrors(JsonNode problem) {
        Set<String> result = new HashSet<>();
        problem.path("fieldErrors").forEach(e -> {
            assertThat(e.path("message").asText()).isNotBlank();
            result.add(e.path("field").asText() + ":" + e.path("code").asText());
        });
        return result;
    }
}
