package com.fitora.crm;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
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
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberSummary;
import com.fitora.member.api.MemberValidationException;
import com.fitora.member.events.MemberCreatedEvent;

/**
 * Boots the whole app against PostgreSQL 16, as {@code TenantApiTestBase} does: Testcontainers when
 * Docker is available, otherwise {@code FITORA_TEST_DB_URL} (+ {@code _USERNAME} /
 * {@code _PASSWORD}); skipped without either. The tests empty the tenant and CRM tables.
 *
 * <p>Seeds two gyms: Atlas (the dev tenant, branches Colombo and Nugegoda) and Pulse (Kandy).
 * {@link FakeMemberApi} stands in for the member module: it publishes {@code MemberCreatedEvent}
 * inside the caller's transaction, as {@code MemberApiService.createFromLead} does.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(CrmApiTestBase.Members.class)
public abstract class CrmApiTestBase {

    public static final UUID ATLAS = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    public static final UUID PULSE = UUID.fromString("00000000-0000-0000-0000-0000000000bb");
    public static final UUID COLOMBO = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    public static final UUID NUGEGODA = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    public static final UUID KANDY = UUID.fromString("00000000-0000-0000-0000-0000000000b3");

    static final String LEADS = "/api/v1/leads";
    static final String OWNER = "OWNER";
    static final String RECEPTIONIST = "RECEPTIONIST";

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

    /** The member module as conversion sees it. */
    @TestConfiguration
    static class Members {
        @Bean
        @Primary
        FakeMemberApi fakeMemberApi(ApplicationEventPublisher events) {
            return new FakeMemberApi(events);
        }
    }

    /**
     * {@code createFromLead} like the member module's: {@code REQUIRED} for a blank first name,
     * {@code 409 ID_NUMBER_ALREADY_EXISTS} for ID number {@value #DUPLICATE_ID}, otherwise a new
     * member announced with {@code MemberCreatedEvent}. With {@link #failAfterEvent} it throws
     * after publishing, as a failing insert would.
     */
    public static class FakeMemberApi implements MemberApi {

        public static final String DUPLICATE_ID = "199000000000";
        public static final UUID EXISTING_MEMBER = UUID.randomUUID();

        private final ApplicationEventPublisher events;
        private final AtomicInteger sequence = new AtomicInteger();
        private final List<CreateMemberFromLead> created = new CopyOnWriteArrayList<>();
        private volatile boolean failAfterEvent;

        FakeMemberApi(ApplicationEventPublisher events) {
            this.events = events;
        }

        // Accessors, not fields: the bean is a transactional (CGLIB) proxy, whose own fields
        // stay empty.

        /** The members created so far, in order. */
        public List<CreateMemberFromLead> created() {
            return List.copyOf(created);
        }

        /** Whether {@code createFromLead} throws after publishing its event. */
        public void failAfterEvent(boolean fail) {
            this.failAfterEvent = fail;
        }

        public void reset() {
            created.clear();
            failAfterEvent = false;
        }

        @Override
        @Transactional
        public MemberSummary createFromLead(CreateMemberFromLead command) {
            if (command.firstName() == null || command.firstName().isBlank()) {
                throw new MemberValidationException("VALIDATION_FAILED", "Some fields are invalid.",
                        List.of(new MemberValidationException.FieldProblem("firstName",
                                "REQUIRED")));
            }
            if (DUPLICATE_ID.equals(command.idNumber())) {
                throw new MemberRuleException(HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS",
                        "Duplicate ID", "A member with this ID number already exists.",
                        Map.of("existingMemberId", EXISTING_MEMBER,
                                "existingMemberNumber", "MEM-000001"));
            }
            UUID id = UUID.randomUUID();
            String number = String.format("MEM-%06d", 100 + sequence.incrementAndGet());
            events.publishEvent(new MemberCreatedEvent(id, TenantContext.requireTenantId(), number,
                    command.homeBranchId(), command.leadId(), Instant.now()));
            if (failAfterEvent) {
                throw new IllegalStateException("The member could not be saved.");
            }
            created.add(command);
            return new MemberSummary(id, number, command.firstName(), command.lastName(),
                    command.preferredName(), null, MemberApiStatus.ACTIVE, command.homeBranchId(),
                    "Colombo", null, false);
        }

        @Override
        public java.util.Optional<MemberSummary> getSummary(UUID memberId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public java.util.Optional<MemberSummary> findByQrToken(String qrToken) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<MemberSummary> findByTrainer(UUID trainerId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public MemberSummary assignTrainer(UUID memberId, UUID trainerId) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<MemberPickerItem> searchForPicker(String query, int limit) {
            throw new UnsupportedOperationException();
        }
    }

    @Autowired
    protected TestRestTemplate http;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected FakeMemberApi members;

    private int counter;

    @BeforeEach
    void seed() {
        jdbc.execute("TRUNCATE lead_followup, lead, branch, tenant CASCADE");
        tenant(ATLAS, "Atlas Fitness", "atlas-fitness");
        tenant(PULSE, "Pulse Studio", "pulse-studio");
        branch(COLOMBO, ATLAS, "Colombo", "CMB");
        branch(NUGEGODA, ATLAS, "Nugegoda", "NUG");
        branch(KANDY, PULSE, "Kandy", "KDY");
        members.reset();
        // The JDK client can send PATCH; the default HttpURLConnection can't.
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    private void tenant(UUID id, String name, String slug) {
        jdbc.update("INSERT INTO tenant (id, name, slug, contact_phone, address, timezone, plan,"
                + " status, owner_full_name, owner_email, owner_phone, subscription_started_on,"
                + " status_changed_at, created_at, updated_at) VALUES (?, ?, ?, '+94112000000',"
                + " '1 Galle Rd, Colombo', 'Asia/Colombo', 'STANDARD', 'ACTIVE', 'Owner',"
                + " ?, '+94771000000', CURRENT_DATE, now(), now(), now())",
                id, name, slug, slug + "@fitora.lk");
    }

    private void branch(UUID id, UUID tenantId, String name, String code) {
        jdbc.update("INSERT INTO branch (id, tenant_id, name, code, address, phone, timezone,"
                + " active, created_at, updated_at) VALUES (?, ?, ?, ?, '1 Main St, Colombo',"
                + " '+94112000000', 'Asia/Colombo', TRUE, now(), now())",
                id, tenantId, name, code);
    }

    /** A caller of a gym: role, its branches (null: the dev default) and {@code X-Branch-Id}. */
    protected record As(String role, UUID tenantId, List<UUID> branchIds, UUID branchHeader) {
    }

    protected static As owner() {
        return new As(OWNER, ATLAS, null, COLOMBO);
    }

    protected static As reception() {
        return new As(RECEPTIONIST, ATLAS, List.of(COLOMBO), COLOMBO);
    }

    protected ResponseEntity<JsonNode> call(As as, HttpMethod method, String path, Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-Dev-Role", as.role());
        headers.set("X-Dev-Tenant-Id", as.tenantId().toString());
        if (as.branchIds() != null) {
            headers.set("X-Dev-Branch-Ids", as.branchIds().stream().map(UUID::toString)
                    .collect(Collectors.joining(",")));
        }
        if (as.branchHeader() != null) {
            headers.set("X-Branch-Id", as.branchHeader().toString());
        }
        return http.exchange(URI.create(http.getRootUri() + path), method,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    /** A valid create body with a fresh phone number; tweak it with {@code put}. */
    protected Map<String, Object> leadBody() {
        counter++;
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("firstName", "Nimali");
        body.put("lastName", "Perera " + counter);
        body.put("phone", String.format("+9477%07d", counter));
        body.put("source", "WALK_IN");
        return body;
    }

    /** Creates a lead as {@code as} and returns it, failing unless 201. */
    protected JsonNode created(As as, Map<String, Object> body) {
        ResponseEntity<JsonNode> response = call(as, HttpMethod.POST, LEADS, body);
        assertThat(response.getStatusCode()).as("create: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    protected String createdId(As as) {
        return created(as, leadBody()).path("id").asText();
    }

    protected JsonNode ok(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    /** An instant {@code minutes} from now, as the API takes it. */
    protected static String inMinutes(long minutes) {
        return Instant.now().plus(minutes, ChronoUnit.MINUTES).truncatedTo(ChronoUnit.SECONDS)
                .toString();
    }

    /** A valid convert body (the member registration fields). */
    protected static Map<String, Object> convertBody(String idNumber) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("firstName", "Nimali");
        body.put("lastName", "Perera");
        body.put("gender", "FEMALE");
        body.put("dateOfBirth", LocalDate.of(1996, 4, 2).toString());
        body.put("phone", "+94771234567");
        body.put("address", Map.of("line1", "5 Lake Rd", "city", "Kandy"));
        body.put("idType", "NIC");
        body.put("idNumber", idNumber);
        body.put("emergencyContacts", List.of(Map.of("name", "Sunil Perera",
                "relationship", "Father", "phone", "+94771234568")));
        return body;
    }

    /** Asserts a ProblemDetail response with this status and code, and returns its body. */
    protected static JsonNode assertProblem(ResponseEntity<JsonNode> response, HttpStatus status,
            String code) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody()).isEqualTo(status);
        assertThat(response.getHeaders().getContentType()).isNotNull()
                .matches(type -> type.isCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        assertThat(response.getBody().path("code").asText()).isEqualTo(code);
        return response.getBody();
    }

    /** {@code fieldErrors} as {@code "field:code"} strings. */
    protected static Set<String> fieldErrors(JsonNode problem) {
        return StreamSupport.stream(problem.path("fieldErrors").spliterator(), false)
                .peek(e -> assertThat(e.path("message").asText()).isNotBlank())
                .map(e -> e.path("field").asText() + ":" + e.path("code").asText())
                .collect(Collectors.toSet());
    }

    /** Values of {@code field} in a JSON array, in order. */
    protected static List<String> values(JsonNode array, String field) {
        return StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.path(field).asText())
                .toList();
    }
}
