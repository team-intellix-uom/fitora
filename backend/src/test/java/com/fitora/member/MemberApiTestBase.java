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

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.TenantContext;
import com.fitora.tenant.support.DevCurrentCaller;
import com.fitora.tenant.support.DevTenantSeeder;

/**
 * Boots the whole app against one PostgreSQL 16 shared by all member API tests, as the tenant
 * module's {@code TenantApiTestBase} does: a Testcontainers database when Docker is available, or
 * an existing one from {@code FITORA_TEST_DB_URL} (plus {@code FITORA_TEST_DB_USERNAME} /
 * {@code FITORA_TEST_DB_PASSWORD}, default {@code fitora}). The tests empty the member tables, so
 * never point that variable at a database you want to keep. Without either, the tests are skipped:
 * each concrete class carries
 * {@code @EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")}.
 *
 * <p>The gyms are the tenant module's {@code dev} seed ({@link DevTenantSeeder}): tenant A is Atlas
 * Fitness (Colombo, Nugegoda), the default dev caller's gym; tenant B is Pulse Studio (Kandy).
 * Requests act as an OWNER of Atlas unless {@link #callAs} names another gym
 * ({@code X-Dev-Tenant-Id}, bound to {@code TenantContext} by the tenant module's dev filter).
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
abstract class MemberApiTestBase {

    static final String MEMBERS = "/api/v1/members";
    /** Tenant A, the default dev caller's gym. */
    static final UUID ATLAS = DevTenantSeeder.ATLAS_TENANT_ID;
    /** Tenant B. */
    static final UUID PULSE = DevTenantSeeder.PULSE_TENANT_ID;
    /** Atlas's Colombo branch: the {@code X-Branch-Id} of most requests. */
    static final UUID MAIN_BRANCH = DevTenantSeeder.ATLAS_COLOMBO_BRANCH_ID;
    static final String MAIN_BRANCH_NAME = "Colombo";
    /** Atlas's Nugegoda branch. */
    static final UUID OTHER_BRANCH = DevTenantSeeder.ATLAS_NUGEGODA_BRANCH_ID;
    static final String OTHER_BRANCH_NAME = "Nugegoda";
    /** Pulse's only branch: another gym's branch, as far as Atlas is concerned. */
    static final UUID PULSE_BRANCH = DevTenantSeeder.PULSE_KANDY_BRANCH_ID;

    private static final String EXTERNAL_DB_URL = System.getenv("FITORA_TEST_DB_URL");

    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    static {
        if (EXTERNAL_DB_URL == null && DockerClientFactory.instance().isDockerAvailable()) {
            postgres.start();
        }
    }

    /** For {@code @EnabledIf}: an external database is configured or the container runs. */
    static boolean databaseAvailable() {
        return EXTERNAL_DB_URL != null || postgres.isRunning();
    }

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        if (EXTERNAL_DB_URL != null) {
            registry.add("spring.datasource.url", () -> EXTERNAL_DB_URL);
            registry.add("spring.datasource.username", () -> env("FITORA_TEST_DB_USERNAME"));
            registry.add("spring.datasource.password", () -> env("FITORA_TEST_DB_PASSWORD"));
        } else if (postgres.isRunning()) {
            registry.add("spring.datasource.url", postgres::getJdbcUrl);
            registry.add("spring.datasource.username", postgres::getUsername);
            registry.add("spring.datasource.password", postgres::getPassword);
        }
    }

    private static String env(String name) {
        String value = System.getenv(name);
        return value == null ? "fitora" : value;
    }

    @Autowired
    TestRestTemplate http;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    Clock clock;

    @Autowired
    ZoneId zone;

    @Autowired
    DevTenantSeeder seeder;

    private int idCounter;
    private TenantContext.Scope atlasScope;

    @BeforeEach
    void cleanMembers() {
        jdbc.execute("TRUNCATE member CASCADE");
        jdbc.update("DELETE FROM tenant_sequences WHERE prefix = 'MEM'");
        // Adds the demo gyms if missing (another suite on a shared database may have emptied them).
        seeder.run(null);
        // The JDK client can send PATCH; the default HttpURLConnection can't.
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        // For tests that call MemberApi directly, as another module would inside a request of Atlas.
        // HTTP requests run on the server's threads and bind their own tenant.
        atlasScope = TenantContext.enter(ATLAS);
    }

    @AfterEach
    void leaveAtlas() {
        atlasScope.close();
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
        return callAs(null, method, path, body, branchId);
    }

    /**
     * {@link #call} as an OWNER of {@code tenantId} (null: the default dev gym, Atlas), sent as
     * {@code X-Dev-Tenant-Id}.
     */
    ResponseEntity<JsonNode> callAs(UUID tenantId, HttpMethod method, String path, Object body,
            UUID branchId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (tenantId != null) {
            headers.set(DevCurrentCaller.TENANT_HEADER, tenantId.toString());
        }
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

    ResponseEntity<JsonNode> patch(String path, Object body) {
        return call(HttpMethod.PATCH, path, body, MAIN_BRANCH);
    }

    ResponseEntity<JsonNode> delete(String path) {
        return call(HttpMethod.DELETE, path, null, MAIN_BRANCH);
    }

    /** A request as an OWNER of Pulse in its Kandy branch. */
    ResponseEntity<JsonNode> asPulse(HttpMethod method, String path, Object body) {
        return callAs(PULSE, method, path, body, PULSE_BRANCH);
    }

    /** Registers {@code body} in tenant B (Pulse, Kandy branch), failing the test unless 201. */
    JsonNode registeredInPulse(Map<String, Object> body) {
        ResponseEntity<JsonNode> response =
                callAs(PULSE, HttpMethod.POST, MEMBERS, body, PULSE_BRANCH);
        assertThat(response.getStatusCode()).as("register in Pulse: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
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
