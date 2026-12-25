package com.fitora.attendance;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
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
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.attendance.domain.AccessReasonCode;
import com.fitora.attendance.support.AccessDecision;
import com.fitora.attendance.support.MembershipAccessCheck;
import com.fitora.attendance.support.MembershipSnapshot;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberSummary;

/**
 * Boots the whole app against PostgreSQL 16, as {@code CrmApiTestBase} does: Testcontainers when
 * Docker is available, otherwise {@code FITORA_TEST_DB_URL} (+ {@code _USERNAME} /
 * {@code _PASSWORD}); skipped without either. The tests empty the tenant and attendance tables.
 *
 * <p>Seeds two gyms: Atlas (the dev tenant, branches Colombo and Nugegoda) and Pulse (Kandy).
 * Stand-ins: {@link FakeMemberApi} for the member module, {@link FakeAccessCheck} for the
 * membership decision, and {@link TestClock}, which starts at {@link #NOW} every test.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(AttendanceApiTestBase.Fakes.class)
public abstract class AttendanceApiTestBase {

    public static final UUID ATLAS = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    public static final UUID PULSE = UUID.fromString("00000000-0000-0000-0000-0000000000bb");
    public static final UUID COLOMBO = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    public static final UUID NUGEGODA = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    public static final UUID KANDY = UUID.fromString("00000000-0000-0000-0000-0000000000b3");

    public static final ZoneId COLOMBO_ZONE = ZoneId.of("Asia/Colombo");
    /** 2026-12-24 09:30 in Asia/Colombo. */
    public static final Instant NOW = Instant.parse("2026-12-24T04:00:00Z");

    static final String ATTENDANCE = "/api/v1/attendance";
    static final String CHECK_IN = ATTENDANCE + "/check-in";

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

    @TestConfiguration
    static class Fakes {
        @Bean
        @Primary
        FakeMemberApi fakeMemberApi() {
            return new FakeMemberApi();
        }

        @Bean
        @Primary
        FakeAccessCheck fakeAccessCheck() {
            return new FakeAccessCheck();
        }

        @Bean
        @Primary
        TestClock testClock() {
            return new TestClock();
        }
    }

    /** A clock the tests move; UTC, like the application's. */
    public static class TestClock extends Clock {

        private volatile Instant instant = NOW;

        public void set(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(instant, zone);
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }

    /**
     * Members of each gym, found by id or QR token within the current tenant only. The picker
     * search matches name, number or phone, leaves archived members out and sorts by last name,
     * as the member module's does.
     */
    public static class FakeMemberApi implements MemberApi {

        private record Entry(UUID tenantId, String qrToken, String phone, MemberSummary summary) {
        }

        private final List<Entry> entries = new CopyOnWriteArrayList<>();

        public void reset() {
            entries.clear();
        }

        /** Adds a member of {@code tenantId} with card {@code qrToken}. */
        public MemberSummary add(UUID tenantId, String qrToken, String memberNumber,
                String firstName, String lastName, String phone, MemberApiStatus status,
                boolean healthWarnings) {
            MemberSummary summary = new MemberSummary(UUID.randomUUID(), memberNumber, firstName,
                    lastName, null, null, status, null, null, null, healthWarnings);
            entries.add(new Entry(tenantId, qrToken, phone, summary));
            return summary;
        }

        private Optional<MemberSummary> find(Predicate<Entry> match) {
            UUID tenantId = TenantContext.requireTenantId();
            return entries.stream()
                    .filter(e -> e.tenantId().equals(tenantId) && match.test(e))
                    .map(Entry::summary)
                    .findFirst();
        }

        @Override
        public Optional<MemberSummary> getSummary(UUID memberId) {
            return find(e -> e.summary().id().equals(memberId));
        }

        @Override
        public Optional<MemberSummary> findByQrToken(String qrToken) {
            return find(e -> e.qrToken().equals(qrToken));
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
            String q = query.strip().toLowerCase(Locale.ROOT);
            UUID tenantId = TenantContext.requireTenantId();
            if (q.length() < 2) {
                return List.of();
            }
            return entries.stream()
                    .filter(e -> e.tenantId().equals(tenantId))
                    .filter(e -> e.summary().status() != MemberApiStatus.ARCHIVED)
                    .filter(e -> e.summary().fullName().toLowerCase(Locale.ROOT).contains(q)
                            || e.summary().memberNumber().toLowerCase(Locale.ROOT).contains(q)
                            || e.phone().contains(q))
                    .sorted(Comparator.comparing(e -> e.summary().lastName()))
                    .limit(Math.min(Math.max(limit, 1), MAX_PICKER_LIMIT))
                    .map(e -> new MemberPickerItem(e.summary().id(), e.summary().memberNumber(),
                            e.summary().firstName(), e.summary().lastName(), null, e.phone(),
                            null, e.summary().status()))
                    .toList();
        }

        @Override
        public MemberSummary createFromLead(CreateMemberFromLead command) {
            throw new UnsupportedOperationException();
        }
    }

    /**
     * The membership decision per member; {@code OK} with {@link #MONTHLY} unless set. Remembers
     * which members it was asked about.
     */
    public static class FakeAccessCheck implements MembershipAccessCheck {

        public static final MembershipSnapshot MONTHLY = new MembershipSnapshot("Monthly Standard",
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), 7, null, List.of(), null);

        private final Map<UUID, AccessDecision> decisions = new ConcurrentHashMap<>();
        private final List<UUID> asked = new CopyOnWriteArrayList<>();

        public void reset() {
            decisions.clear();
            asked.clear();
        }

        public void decide(UUID memberId, AccessReasonCode code, MembershipSnapshot membership) {
            decisions.put(memberId, new AccessDecision(code, membership));
        }

        public List<UUID> asked() {
            return List.copyOf(asked);
        }

        @Override
        public AccessDecision check(UUID memberId, UUID branchId, Instant at) {
            asked.add(memberId);
            return decisions.getOrDefault(memberId,
                    new AccessDecision(AccessReasonCode.OK, MONTHLY));
        }
    }

    @Autowired
    protected TestRestTemplate http;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected FakeMemberApi members;

    @Autowired
    protected FakeAccessCheck accessCheck;

    @Autowired
    protected TestClock clock;

    /** Atlas, active, card {@code QR-ATLAS-0001}, with a health warning. */
    protected MemberSummary nimal;
    /** Atlas, active, card {@code QR-ATLAS-0002}. */
    protected MemberSummary kasun;
    /** Atlas, archived, card {@code QR-ATLAS-0003}. */
    protected MemberSummary hiruni;
    /** Pulse, active, card {@code QR-PULSE-0001}. */
    protected MemberSummary sameera;

    @BeforeEach
    void seed() {
        jdbc.execute("TRUNCATE attendance_visit, attendance_denied_attempt, branch, tenant"
                + " CASCADE");
        tenant(ATLAS, "Atlas Fitness", "atlas-fitness");
        tenant(PULSE, "Pulse Studio", "pulse-studio");
        branch(COLOMBO, ATLAS, "Colombo", "CMB");
        branch(NUGEGODA, ATLAS, "Nugegoda", "NUG");
        branch(KANDY, PULSE, "Kandy", "KDY");
        members.reset();
        accessCheck.reset();
        clock.set(NOW);
        nimal = members.add(ATLAS, "QR-ATLAS-0001", "MEM-000001", "Nimal", "Perera",
                "+94771000001", MemberApiStatus.ACTIVE, true);
        kasun = members.add(ATLAS, "QR-ATLAS-0002", "MEM-000002", "Kasun", "Silva",
                "+94771000002", MemberApiStatus.ACTIVE, false);
        hiruni = members.add(ATLAS, "QR-ATLAS-0003", "MEM-000003", "Hiruni", "Jayawardena",
                "+94771000003", MemberApiStatus.ARCHIVED, false);
        sameera = members.add(PULSE, "QR-PULSE-0001", "MEM-000001", "Sameera", "Gunawardena",
                "+94771000004", MemberApiStatus.ACTIVE, false);
        // The JDK client reads 4xx bodies without throwing on POST.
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

    /**
     * A caller of a gym: role, its branches (null: the dev default) and {@code X-Branch-Id}
     * (null: none sent).
     */
    protected record As(String role, UUID tenantId, List<UUID> branchIds, String branchHeader) {

        /** The same caller with another {@code X-Branch-Id}. */
        As at(Object branch) {
            return new As(role, tenantId, branchIds, branch == null ? null : branch.toString());
        }
    }

    protected static As owner() {
        return new As("OWNER", ATLAS, null, COLOMBO.toString());
    }

    protected static As reception() {
        return new As("RECEPTIONIST", ATLAS, List.of(COLOMBO), COLOMBO.toString());
    }

    protected static As pulseReception() {
        return new As("RECEPTIONIST", PULSE, List.of(KANDY), KANDY.toString());
    }

    protected static As atlas(String role) {
        return new As(role, ATLAS, List.of(COLOMBO), COLOMBO.toString());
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
            headers.set("X-Branch-Id", as.branchHeader());
        }
        return http.exchange(URI.create(http.getRootUri() + path), method,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    protected ResponseEntity<JsonNode> checkIn(As as, Object body) {
        return call(as, HttpMethod.POST, CHECK_IN, body);
    }

    protected ResponseEntity<JsonNode> checkOut(As as, Object visitId) {
        return call(as, HttpMethod.POST, ATTENDANCE + "/" + visitId + "/check-out", null);
    }

    protected static Map<String, Object> card(String qrToken) {
        return Map.of("qrToken", qrToken);
    }

    protected static Map<String, Object> manual(UUID memberId) {
        return Map.of("memberId", memberId.toString());
    }

    /** Checks {@code body} in as {@code as}, expects it granted, and returns the visit id. */
    protected String checkedIn(As as, Object body) {
        JsonNode result = ok(checkIn(as, body));
        assertThat(result.path("allowed").asBoolean()).as("result: %s", result).isTrue();
        return result.path("visitId").asText();
    }

    protected JsonNode ok(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.OK);
        return response.getBody();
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
                .map(e -> e.path("field").asText() + ":" + e.path("code").asText())
                .collect(Collectors.toSet());
    }

    /** A GET as {@code role} of {@code tenantId} whose member record is {@code memberId}. */
    protected ResponseEntity<JsonNode> getAsMember(String role, UUID tenantId, UUID memberId,
            String path) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Dev-Role", role);
        headers.set("X-Dev-Tenant-Id", tenantId.toString());
        if (memberId != null) {
            headers.set("X-Dev-Member-Id", memberId.toString());
        }
        return http.exchange(URI.create(http.getRootUri() + path), HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class);
    }

    /** A GET as {@code as} read as text, sending {@code Accept: accept}. */
    protected ResponseEntity<String> getText(As as, String path, String accept) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ACCEPT, accept);
        headers.set("X-Dev-Role", as.role());
        headers.set("X-Dev-Tenant-Id", as.tenantId().toString());
        if (as.branchIds() != null) {
            headers.set("X-Dev-Branch-Ids", as.branchIds().stream().map(UUID::toString)
                    .collect(Collectors.joining(",")));
        }
        if (as.branchHeader() != null) {
            headers.set("X-Branch-Id", as.branchHeader());
        }
        return http.exchange(URI.create(http.getRootUri() + path), HttpMethod.GET,
                new HttpEntity<>(headers), String.class);
    }

    /** Stores a visit of {@code member} directly; {@code out} null = still in. */
    protected UUID visit(MemberSummary member, UUID tenantId, UUID branchId, Instant in,
            Instant out, String method) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO attendance_visit (id, tenant_id, branch_id, member_id,"
                + " member_number, member_name, method, checked_in_at, checked_out_at,"
                + " created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, tenantId, branchId,
                member.id(), member.memberNumber(), member.fullName(), method, timestamp(in),
                out == null ? null : timestamp(out), timestamp(in));
        return id;
    }

    /** Stores a refused check-in of {@code member} directly. */
    protected void deniedAttempt(MemberSummary member, UUID tenantId, UUID branchId, Instant at) {
        jdbc.update("INSERT INTO attendance_denied_attempt (id, tenant_id, branch_id, member_id,"
                + " member_number, member_name, reason_code, method, attempted_at) VALUES"
                + " (?, ?, ?, ?, ?, ?, 'EXPIRED', 'QR', ?)", UUID.randomUUID(), tenantId,
                branchId, member.id(), member.memberNumber(), member.fullName(), timestamp(at));
    }

    private static OffsetDateTime timestamp(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    /** An instant at {@code time} on {@code date} in Asia/Colombo. */
    protected static Instant colombo(String date, String time) {
        return LocalDateTime.parse(date + "T" + time).atZone(COLOMBO_ZONE).toInstant();
    }

    /** Values of {@code field} in a JSON array, in order. */
    protected static List<String> values(JsonNode array, String field) {
        return StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.path(field).asText())
                .toList();
    }

    protected int count(String table) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
        return n == null ? 0 : n;
    }
}
