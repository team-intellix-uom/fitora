package com.fitora.tenant;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.tenant.support.DevCurrentCaller;

/**
 * Boots the whole app against one PostgreSQL 16 shared by all tenant API tests: a Testcontainers
 * database when Docker is available, or an existing one from {@code FITORA_TEST_DB_URL} (plus
 * {@code FITORA_TEST_DB_USERNAME} / {@code FITORA_TEST_DB_PASSWORD}, default {@code fitora}) on
 * machines without Docker. The tests empty the tenant tables, so never point that variable at a
 * database you want to keep. Without either, the tests are skipped.
 *
 * <p>Each concrete class carries
 * {@code @EnabledIf("com.fitora.tenant.TenantApiTestBase#databaseAvailable")}.
 *
 * <p>Requests act as the caller given by the {@code X-Dev-*} headers ({@link DevCurrentCaller}).
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
public abstract class TenantApiTestBase {

    static final String TENANTS = "/api/v1/platform/tenants";
    static final String BRANCHES = "/api/v1/branches";
    static final String SUPER_ADMIN = "SUPER_ADMIN";
    static final String OWNER = "OWNER";

    private static final String EXTERNAL_DB_URL = System.getenv("FITORA_TEST_DB_URL");

    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    static {
        if (EXTERNAL_DB_URL == null && DockerClientFactory.instance().isDockerAvailable()) {
            postgres.start();
        }
    }

    /** For {@code @EnabledIf}: an external database is configured or the container runs. */
    public static boolean databaseAvailable() {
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
    RecordedTenantEvents events;

    private int counter;

    @BeforeEach
    void cleanTenants() {
        jdbc.execute("TRUNCATE branch, tenant CASCADE");
        events.clear();
        // The JDK client can send PATCH; the default HttpURLConnection can't.
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    /** A valid register body with a fresh slug and owner email; tweak it with {@code put}. */
    Map<String, Object> registerBody() {
        counter++;
        Map<String, Object> gym = new LinkedHashMap<>(Map.of(
                "name", "Iron Temple " + counter,
                "slug", "iron-temple-" + counter,
                "contactPhone", "+94771234567",
                "address", "12 Galle Rd, Colombo 03"));
        Map<String, Object> owner = new LinkedHashMap<>(Map.of(
                "fullName", "Sunil Silva",
                "email", "sunil" + counter + "@irontemple.lk",
                "phone", "+94771234568"));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("gym", gym);
        body.put("owner", owner);
        body.put("plan", "STANDARD");
        body.put("startTrial", true);
        return body;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> gym(Map<String, Object> body) {
        return (Map<String, Object>) body.get("gym");
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> owner(Map<String, Object> body) {
        return (Map<String, Object>) body.get("owner");
    }

    /** Registers a gym as Super Admin and returns its detail, failing unless 201. */
    JsonNode registered(Map<String, Object> body) {
        ResponseEntity<JsonNode> response = call(SUPER_ADMIN, null, null, HttpMethod.POST,
                TENANTS, body);
        assertThat(response.getStatusCode()).as("register: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    /** Registers a fresh gym and returns its id. */
    UUID registeredTenantId() {
        return UUID.fromString(registered(registerBody()).path("id").asText());
    }

    /**
     * Sends a request as {@code role} of {@code tenantId} (null: the {@code fitora.dev.*}
     * default) limited to {@code branchIds} (null: the default). {@code path} is sent exactly as
     * written (already URL-encoded).
     */
    ResponseEntity<JsonNode> call(String role, UUID tenantId, List<UUID> branchIds,
            HttpMethod method, String path, Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (role != null) {
            headers.set(DevCurrentCaller.ROLE_HEADER, role);
        }
        if (tenantId != null) {
            headers.set(DevCurrentCaller.TENANT_HEADER, tenantId.toString());
        }
        if (branchIds != null) {
            headers.set(DevCurrentCaller.BRANCHES_HEADER, branchIds.stream()
                    .map(UUID::toString).collect(Collectors.joining(",")));
        }
        return http.exchange(URI.create(http.getRootUri() + path), method,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    LocalDate today() {
        return LocalDate.now(clock.withZone(ZoneId.of("Asia/Colombo")));
    }

    /** Asserts a ProblemDetail response with this status and code, and returns its body. */
    static JsonNode assertProblem(ResponseEntity<JsonNode> response, HttpStatus status,
            String code) {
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
        return StreamSupport.stream(problem.path("fieldErrors").spliterator(), false)
                .peek(e -> assertThat(e.path("message").asText()).isNotBlank())
                .map(e -> e.path("field").asText() + ":" + e.path("code").asText())
                .collect(Collectors.toSet());
    }

    /** Values of {@code field} in a JSON array, in order. */
    static List<String> values(JsonNode array, String field) {
        return StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.path(field).asText())
                .toList();
    }
}
