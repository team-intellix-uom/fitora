package com.fitora.common.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.fitora.common.api.SequenceService;
import com.fitora.common.api.TenantContext;

/**
 * {@code SequenceService} against a real PostgreSQL 16, as {@code FitoraApplicationTests}. Skipped
 * when Docker is unavailable. Each test uses fresh tenant ids, so no cleanup is needed.
 */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class JdbcSequenceServiceTests {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    @Autowired
    SequenceService sequences;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TransactionTemplate tx;

    @Autowired
    Clock clock;

    @Autowired
    ZoneId defaultBusinessZone;

    private String next(UUID tenantId, String prefix) {
        try (TenantContext.Scope ignored = TenantContext.enter(tenantId)) {
            return sequences.next(prefix);
        }
    }

    private int businessYear() {
        return LocalDate.now(clock.withZone(defaultBusinessZone)).getYear();
    }

    @Test
    void formatsMemberInvoiceAndReceiptNumbers() {
        UUID tenant = UUID.randomUUID();
        int year = businessYear();

        assertThat(next(tenant, "MEM")).isEqualTo("MEM-000001");
        assertThat(next(tenant, "MEM")).isEqualTo("MEM-000002");
        assertThat(next(tenant, "INV")).isEqualTo("INV-" + year + "-000001");
        assertThat(next(tenant, "RCPT")).isEqualTo("RCPT-" + year + "-000001");
        assertThat(next(tenant, "INV")).isEqualTo("INV-" + year + "-000002");
    }

    @Test
    void eachTenantCountsOnItsOwn() {
        UUID atlas = UUID.randomUUID();
        UUID pulse = UUID.randomUUID();

        next(atlas, "MEM");
        next(atlas, "MEM");
        assertThat(next(pulse, "MEM")).isEqualTo("MEM-000001");
        assertThat(next(atlas, "MEM")).isEqualTo("MEM-000003");
        assertThat(jdbc.queryForObject("SELECT last_value FROM tenant_sequences"
                + " WHERE tenant_id = ? AND prefix = 'MEM'", Long.class, pulse)).isEqualTo(1L);
    }

    @Test
    void twentyThreadsGetTwentyDifferentNumbers() throws Exception {
        UUID tenant = UUID.randomUUID();
        int threads = 20;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                results.add(pool.submit(() -> {
                    start.await();
                    try (TenantContext.Scope ignored = TenantContext.enter(tenant)) {
                        return tx.execute(status -> sequences.next("MEM"));
                    }
                }));
            }
            start.countDown();
            List<String> numbers = new ArrayList<>();
            for (Future<String> result : results) {
                numbers.add(result.get(60, TimeUnit.SECONDS));
            }

            assertThat(numbers).doesNotHaveDuplicates()
                    .containsExactlyInAnyOrderElementsOf(IntStream.rangeClosed(1, threads)
                            .mapToObj(n -> String.format("MEM-%06d", n)).toList());
        } finally {
            pool.shutdownNow();
        }
        assertThat(next(tenant, "MEM")).isEqualTo("MEM-000021");
    }

    @Test
    void aRolledBackNumberIsHandedOutAgain() {
        UUID tenant = UUID.randomUUID();
        try (TenantContext.Scope ignored = TenantContext.enter(tenant)) {
            String first = tx.execute(status -> {
                String number = sequences.next("RCPT");
                status.setRollbackOnly();
                return number;
            });
            assertThat(first).endsWith("-000001");
            assertThat(sequences.next("RCPT")).as("no gap after a rollback").isEqualTo(first);
        }
    }

    @Test
    void theYearIsTheBusinessYearInColombo() {
        UUID tenant = UUID.randomUUID();
        // 19:00 UTC on 31 December is already 00:30 on 1 January in Colombo (UTC+05:30).
        Clock newYearsEve = Clock.fixed(Instant.parse("2026-12-31T19:00:00Z"), ZoneOffset.UTC);
        JdbcSequenceService service =
                new JdbcSequenceService(jdbc, newYearsEve, ZoneId.of("Asia/Colombo"));

        try (TenantContext.Scope ignored = TenantContext.enter(tenant)) {
            assertThat(inTransaction(service, "INV")).isEqualTo("INV-2027-000001");
            assertThat(inTransaction(service, "MEM")).isEqualTo("MEM-000001");
        }
        JdbcSequenceService lastYear = new JdbcSequenceService(jdbc,
                Clock.fixed(Instant.parse("2026-12-31T18:00:00Z"), ZoneOffset.UTC),
                ZoneId.of("Asia/Colombo"));
        try (TenantContext.Scope ignored = TenantContext.enter(tenant)) {
            assertThat(inTransaction(lastYear, "INV"))
                    .as("2026 counts separately from 2027").isEqualTo("INV-2026-000001");
            assertThat(inTransaction(service, "INV")).isEqualTo("INV-2027-000002");
        }
    }

    /** A service built by hand has no transactional proxy, so wrap it in one. */
    private String inTransaction(SequenceService service, String prefix) {
        return tx.execute(status -> service.next(prefix));
    }

    @Test
    void keepsCountingPastSixDigits() {
        UUID tenant = UUID.randomUUID();
        next(tenant, "MEM");
        jdbc.update("UPDATE tenant_sequences SET last_value = 999999 WHERE tenant_id = ?", tenant);
        assertThat(next(tenant, "MEM")).isEqualTo("MEM-1000000");
    }

    @Test
    void refusesMalformedPrefixes() {
        UUID tenant = UUID.randomUUID();
        for (String prefix : new String[] {"mem", "M", "ABCDEFGHIJK", "MEM-", "", null}) {
            assertThatThrownBy(() -> next(tenant, prefix)).as("prefix %s", prefix)
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    void needsATenant() {
        assertThatThrownBy(() -> sequences.next("MEM")).isInstanceOf(IllegalStateException.class);
    }
}
