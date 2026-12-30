package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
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
import com.fitora.auth.api.Roles;
import com.fitora.auth.security.AuthPrincipal;
import com.fitora.auth.security.JwtService;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberSummary;

/**
 * Boots the whole app against PostgreSQL 16, as {@code AttendanceApiTestBase} does:
 * Testcontainers when Docker is available, otherwise {@code FITORA_TEST_DB_URL} (+
 * {@code _USERNAME} / {@code _PASSWORD}); skipped without either. Every test starts with empty
 * billing tables and number sequences, so the first invoice of a gym is {@code INV-2026-000001}.
 *
 * <p>Seeds two gyms: Atlas (the dev tenant, branches Colombo and Nugegoda) and Pulse (Kandy).
 * Stand-ins: {@link FakeMemberApi} for the member module and {@link TestClock}, which starts at
 * {@link #NOW} every test.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(BillingApiTestBase.Fakes.class)
public abstract class BillingApiTestBase {

    public static final UUID ATLAS = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    public static final UUID PULSE = UUID.fromString("00000000-0000-0000-0000-0000000000bb");
    public static final UUID COLOMBO = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    public static final UUID NUGEGODA = UUID.fromString("00000000-0000-0000-0000-0000000000b2");
    public static final UUID KANDY = UUID.fromString("00000000-0000-0000-0000-0000000000b3");

    public static final ZoneId COLOMBO_ZONE = ZoneId.of("Asia/Colombo");
    /** 2026-12-24 09:30 in Asia/Colombo. */
    public static final Instant NOW = Instant.parse("2026-12-24T04:00:00Z");
    public static final LocalDate TODAY = LocalDate.of(2026, 12, 24);

    protected static final String INVOICES = "/api/v1/invoices";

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
     * Members of each gym, found by id within the current tenant only, any status. The picker
     * search matches name or number, leaves archived and erased members out and sorts by last
     * name, as the member module's does. Counts its lookups.
     */
    public static class FakeMemberApi implements MemberApi {

        private record Entry(UUID tenantId, MemberSummary summary) {
        }

        private final List<Entry> entries = new CopyOnWriteArrayList<>();
        private final List<UUID> lookups = new CopyOnWriteArrayList<>();

        public void reset() {
            entries.clear();
            lookups.clear();
        }

        public MemberSummary add(UUID tenantId, String memberNumber, String firstName,
                String lastName, MemberApiStatus status) {
            MemberSummary summary = new MemberSummary(UUID.randomUUID(), memberNumber, firstName,
                    lastName, null, null, status, null, null, null, false);
            entries.add(new Entry(tenantId, summary));
            return summary;
        }

        /** Changes a member's status, e.g. archives them after they were invoiced. */
        public void setStatus(UUID memberId, MemberApiStatus status) {
            entries.replaceAll(e -> {
                if (!e.summary().id().equals(memberId)) {
                    return e;
                }
                MemberSummary s = e.summary();
                return new Entry(e.tenantId(), new MemberSummary(s.id(), s.memberNumber(),
                        s.firstName(), s.lastName(), s.preferredName(), s.photoUrl(), status,
                        s.homeBranchId(), s.homeBranchName(), s.assignedTrainerId(),
                        s.hasActiveHealthWarnings()));
            });
        }

        /** The member ids {@link #getSummary} was asked for, in order. */
        public List<UUID> lookups() {
            return List.copyOf(lookups);
        }

        public void clearLookups() {
            lookups.clear();
        }

        @Override
        public Optional<MemberSummary> getSummary(UUID memberId) {
            lookups.add(memberId);
            UUID tenantId = TenantContext.requireTenantId();
            return entries.stream()
                    .filter(e -> e.tenantId().equals(tenantId)
                            && e.summary().id().equals(memberId))
                    .map(Entry::summary)
                    .findFirst();
        }

        @Override
        public Optional<MemberSummary> findByQrToken(String qrToken) {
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
            String q = query.strip().toLowerCase(Locale.ROOT);
            UUID tenantId = TenantContext.requireTenantId();
            if (q.length() < 2) {
                return List.of();
            }
            return entries.stream()
                    .filter(e -> e.tenantId().equals(tenantId))
                    .filter(e -> e.summary().status() == MemberApiStatus.ACTIVE
                            || e.summary().status() == MemberApiStatus.INACTIVE)
                    .filter(e -> e.summary().fullName().toLowerCase(Locale.ROOT).contains(q)
                            || e.summary().memberNumber().toLowerCase(Locale.ROOT).contains(q))
                    .sorted(Comparator.comparing(e -> e.summary().lastName()))
                    .limit(Math.min(Math.max(limit, 1), MAX_PICKER_LIMIT))
                    .map(e -> new MemberPickerItem(e.summary().id(), e.summary().memberNumber(),
                            e.summary().firstName(), e.summary().lastName(), null, null, null,
                            e.summary().status()))
                    .toList();
        }

        @Override
        public MemberSummary createFromLead(CreateMemberFromLead command) {
            throw new UnsupportedOperationException();
        }
    }

    @Autowired
    protected TestRestTemplate http;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected FakeMemberApi members;

    @Autowired
    protected TestClock clock;

    @Autowired
    private JwtService jwt;

    /** Atlas, active, MEM-000012. */
    protected MemberSummary nimal;
    /** Atlas, active, MEM-000003. */
    protected MemberSummary kasun;
    /** Atlas, archived, MEM-000020. */
    protected MemberSummary hiruni;
    /** Pulse, active, MEM-000001. */
    protected MemberSummary sameera;

    @BeforeEach
    void seed() {
        jdbc.execute("TRUNCATE billing_idempotency_key, billing_payment_allocation,"
                + " billing_payment, billing_invoice_item, billing_invoice, tenant_sequences,"
                + " branch, tenant CASCADE");
        tenant(ATLAS, "Atlas Fitness", "atlas-fitness");
        tenant(PULSE, "Pulse Studio", "pulse-studio");
        branch(COLOMBO, ATLAS, "Colombo", "CMB");
        branch(NUGEGODA, ATLAS, "Nugegoda", "NUG");
        branch(KANDY, PULSE, "Kandy", "KDY");
        members.reset();
        clock.set(NOW);
        nimal = members.add(ATLAS, "MEM-000012", "Nimal", "Perera", MemberApiStatus.ACTIVE);
        kasun = members.add(ATLAS, "MEM-000003", "Kasun", "Silva", MemberApiStatus.ACTIVE);
        hiruni = members.add(ATLAS, "MEM-000020", "Hiruni", "Jayawardena",
                MemberApiStatus.ARCHIVED);
        sameera = members.add(PULSE, "MEM-000001", "Sameera", "Gunawardena",
                MemberApiStatus.ACTIVE);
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

    // ---- Callers -----------------------------------------------------------------------------

    /**
     * A caller: role, gym, {@code X-Branch-Id} (null: none sent) and assigned branches.
     *
     * <p>Without {@code branchIds} the caller comes from {@code X-Dev-*} headers (auth's
     * {@code DevCallerSecurityChain}, which assigns no branches). With them, the request carries a
     * real access token and goes through auth's {@code JwtAuthenticationFilter}, which also checks
     * {@code X-Branch-Id} against those branches.
     */
    protected record As(String role, UUID tenantId, String branchHeader, List<UUID> branchIds) {

        /** The same caller with another {@code X-Branch-Id}. */
        public As at(Object branch) {
            return new As(role, tenantId, branch == null ? null : branch.toString(), branchIds);
        }
    }

    protected static As owner() {
        return new As("OWNER", ATLAS, COLOMBO.toString(), null);
    }

    protected static As atlas(String role) {
        return new As(role, ATLAS, COLOMBO.toString(), null);
    }

    protected static As pulse(String role) {
        return new As(role, PULSE, KANDY.toString(), null);
    }

    /** An Atlas caller signed in with a token that assigns {@code branches}. */
    protected static As signedIn(String role, UUID... branches) {
        return new As(role, ATLAS, branches.length == 0 ? null : branches[0].toString(),
                List.of(branches));
    }

    protected HttpHeaders headers(As as) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (as.branchIds() != null) {
            headers.setBearerAuth(jwt.issue(new AuthPrincipal(UUID.randomUUID(), as.tenantId(),
                    Roles.valueOf(as.role()), as.branchIds())));
        } else {
            headers.set("X-Dev-Role", as.role());
            headers.set("X-Dev-Tenant-Id", as.tenantId().toString());
        }
        if (as.branchHeader() != null) {
            headers.set("X-Branch-Id", as.branchHeader());
        }
        return headers;
    }

    protected ResponseEntity<JsonNode> call(As as, HttpMethod method, String path, Object body) {
        return http.exchange(URI.create(http.getRootUri() + path), method,
                new HttpEntity<>(body, headers(as)), JsonNode.class);
    }

    protected ResponseEntity<JsonNode> get(As as, String path) {
        return call(as, HttpMethod.GET, path, null);
    }

    protected ResponseEntity<JsonNode> post(As as, String path, Object body) {
        return call(as, HttpMethod.POST, path, body);
    }

    // ---- Bodies ------------------------------------------------------------------------------

    /** A line of a {@code POST /invoices} body. */
    protected static Map<String, Object> line(String description, Object quantity,
            Object unitPrice, String discountType, Object discountValue, Object taxRate) {
        Map<String, Object> line = new HashMap<>();
        line.put("description", description);
        line.put("quantity", quantity);
        line.put("unitPrice", unitPrice);
        line.put("discountType", discountType);
        line.put("discountValue", discountValue);
        line.put("taxRate", taxRate);
        return line;
    }

    /** The doc's example: locker 2500 −10% +15% tax, and two towels at 300. */
    protected static List<Map<String, Object>> docLines() {
        return List.of(line("Locker rental (Oct)", 1, 2500.0, "PERCENT", 10, 15),
                line("Towel", 2, 300.0, "AMOUNT", 0, 0));
    }

    protected static Map<String, Object> invoiceBody(UUID memberId, LocalDate issueDate,
            LocalDate dueDate, List<Map<String, Object>> lines) {
        Map<String, Object> body = new HashMap<>();
        body.put("memberId", memberId == null ? null : memberId.toString());
        body.put("issueDate", issueDate == null ? null : issueDate.toString());
        body.put("dueDate", dueDate == null ? null : dueDate.toString());
        body.put("notes", null);
        body.put("lines", lines == null ? null : new ArrayList<>(lines));
        return body;
    }

    /** Creates the doc's invoice (3187.50) for {@code member} as {@code as}; returns its body. */
    protected JsonNode createInvoice(As as, UUID memberId, LocalDate issueDate,
            LocalDate dueDate) {
        return created(post(as, INVOICES, invoiceBody(memberId, issueDate, dueDate, docLines())));
    }

    /** Creates a one-line invoice of {@code amount} with no discount or tax. */
    protected JsonNode createInvoice(As as, UUID memberId, LocalDate issueDate, LocalDate dueDate,
            String amount) {
        return created(post(as, INVOICES, invoiceBody(memberId, issueDate, dueDate,
                List.of(line("Service", 1, new BigDecimal(amount), "AMOUNT", 0, 0)))));
    }

    protected static final String PAYMENTS = "/api/v1/payments";

    /** {@code {invoiceId, amount}} of a {@code POST /payments} body. */
    protected static Map<String, Object> allocation(Object invoiceId, Object amount) {
        Map<String, Object> allocation = new HashMap<>();
        allocation.put("invoiceId", invoiceId == null ? null : invoiceId.toString());
        allocation.put("amount", amount);
        return allocation;
    }

    /** A {@code POST /payments} body. */
    @SafeVarargs
    protected static Map<String, Object> paymentBody(UUID memberId, String method, Object amount,
            String reference, Map<String, Object>... allocations) {
        Map<String, Object> body = new HashMap<>();
        body.put("memberId", memberId == null ? null : memberId.toString());
        body.put("method", method);
        body.put("amount", amount);
        body.put("reference", reference);
        body.put("allocations", List.of(allocations));
        return body;
    }

    /** {@code POST /payments} with {@code Idempotency-Key: key} (null: none sent). */
    protected ResponseEntity<JsonNode> pay(As as, Object key, Object body) {
        HttpHeaders headers = headers(as);
        if (key != null) {
            headers.set("Idempotency-Key", key.toString());
        }
        return http.exchange(URI.create(http.getRootUri() + PAYMENTS), HttpMethod.POST,
                new HttpEntity<>(body, headers), JsonNode.class);
    }

    /** Pays {@code amount} of one invoice in cash with a fresh key; returns the payment. */
    protected JsonNode payCash(As as, UUID memberId, String invoiceId, String amount) {
        BigDecimal value = new BigDecimal(amount);
        return created(pay(as, UUID.randomUUID(), paymentBody(memberId, "CASH", value, null,
                allocation(invoiceId, value))));
    }

    /** {@code amount_paid} of an invoice, read from the table. */
    protected BigDecimal amountPaid(String invoiceId) {
        return jdbc.queryForObject("SELECT amount_paid FROM billing_invoice WHERE id = ?",
                BigDecimal.class, UUID.fromString(invoiceId));
    }

    protected int countRows(String table) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
        return n == null ? 0 : n;
    }

    /** Marks {@code amount} of an invoice as paid, directly (payments arrive with M4-2 (d)). */
    protected void markPaid(String invoiceId, String amount) {
        jdbc.update("UPDATE billing_invoice SET amount_paid = amount_paid + ?, status = CASE"
                + " WHEN amount_paid + ? = total THEN 'PAID' ELSE 'PARTIALLY_PAID' END"
                + " WHERE id = ?", new BigDecimal(amount), new BigDecimal(amount),
                UUID.fromString(invoiceId));
    }

    // ---- Assertions --------------------------------------------------------------------------

    protected static JsonNode ok(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    protected static JsonNode created(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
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

    /** Values of {@code field} in a JSON array, in order. */
    protected static List<String> values(JsonNode array, String field) {
        return StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.path(field).asText())
                .toList();
    }
}
