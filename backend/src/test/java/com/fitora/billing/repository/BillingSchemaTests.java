package com.fitora.billing.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.groups.Tuple.tuple;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.fitora.billing.api.DiscountType;
import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.billing.api.PaymentMethod;
import com.fitora.billing.domain.Invoice;
import com.fitora.billing.domain.Payment;
import com.fitora.common.api.Money;
import com.fitora.common.api.SequenceService;
import com.fitora.common.api.TenantContext;

import jakarta.persistence.EntityManager;

/**
 * The billing tables (V202612291200__billing_init.sql), entities and repositories against a real
 * PostgreSQL 16, as {@code JdbcSequenceServiceTests}. Skipped when Docker is unavailable. Each
 * test uses fresh tenant ids, so no cleanup is needed.
 */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class BillingSchemaTests {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    private static final LocalDate ISSUED_ON = LocalDate.of(2026, 10, 18);
    private static final LocalDate DUE_ON = LocalDate.of(2026, 11, 1);
    private static final Instant NOW = Instant.parse("2026-10-18T04:30:00Z");

    @Autowired
    InvoiceRepository invoices;

    @Autowired
    PaymentRepository payments;

    @Autowired
    IdempotencyKeyStore keys;

    @Autowired
    SequenceService sequences;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TransactionTemplate tx;

    @Autowired
    EntityManager em;

    @Autowired
    Clock clock;

    @Autowired
    ZoneId defaultBusinessZone;

    private final UUID atlas = UUID.randomUUID();
    private final UUID pulse = UUID.randomUUID();
    private final UUID colombo = UUID.randomUUID();
    private final UUID nimal = UUID.randomUUID();

    private final ExecutorService pool = Executors.newFixedThreadPool(2);

    @AfterEach
    void stopPool() {
        pool.shutdownNow();
    }

    // ---- Helpers -----------------------------------------------------------------------------

    /** Runs {@code work} in a transaction of {@code tenantId}. */
    private <T> T inTenant(UUID tenantId, Supplier<T> work) {
        try (TenantContext.Scope ignored = TenantContext.enter(tenantId)) {
            return tx.execute(status -> work.get());
        }
    }

    private static NewInvoiceLine line(String description, int quantity, String unitPrice,
            DiscountType type, String discountValue, String taxRate) {
        return new NewInvoiceLine(description, quantity, Money.of(unitPrice), type,
                new BigDecimal(discountValue), new BigDecimal(taxRate));
    }

    /** The doc's service invoice: locker 2500 −10% +15% tax (2587.50) and two towels (600). */
    private static List<NewInvoiceLine> docLines() {
        return List.of(
                line("Locker rental (Oct)", 1, "2500", DiscountType.PERCENT, "10", "15"),
                line("Towel", 2, "300", DiscountType.AMOUNT, "0", "0"));
    }

    private Invoice newInvoice(String number, List<NewInvoiceLine> lines) {
        return new Invoice(UUID.randomUUID(), number, colombo, nimal, InvoiceSource.SERVICE, null,
                ISSUED_ON, DUE_ON, null, lines, null, NOW);
    }

    /** Saves the doc's invoice in {@code tenantId} and returns its id. */
    private UUID saveInvoice(UUID tenantId, String number) {
        return inTenant(tenantId, () -> invoices.save(newInvoice(number, docLines())).getId());
    }

    /** Inserts an invoice row as it is, bypassing the entity's own checks. */
    private void insertInvoice(UUID tenantId, UUID id, String number, String total, String paid,
            String status) {
        jdbc.update("INSERT INTO billing_invoice (id, tenant_id, number, branch_id, member_id,"
                + " source, status, issue_date, due_date, subtotal, discount_total, tax_total,"
                + " total, amount_paid, created_at) VALUES (?, ?, ?, ?, ?, 'SERVICE', ?, ?, ?,"
                + " ?, 0, 0, ?, ?, now())", id, tenantId, number, colombo, nimal, status, ISSUED_ON,
                DUE_ON, new BigDecimal(total), new BigDecimal(total), new BigDecimal(paid));
    }

    /** Inserts line {@code lineNo}: 1 × 100.00 at 15% tax, with the given tax amount. */
    private void insertItem(UUID tenantId, UUID invoiceId, int lineNo, String lineTax) {
        BigDecimal tax = new BigDecimal(lineTax);
        jdbc.update("INSERT INTO billing_invoice_item (id, tenant_id, invoice_id, line_no,"
                + " description, quantity, unit_price, discount_type, discount_value,"
                + " discount_amount, tax_rate, line_subtotal, line_tax, line_total) VALUES"
                + " (?, ?, ?, ?, 'Towel', 1, 100, 'AMOUNT', 0, 0, 15, 100, ?, ?)",
                UUID.randomUUID(), tenantId, invoiceId, lineNo, tax,
                new BigDecimal("100").add(tax));
    }

    private void insertPayment(UUID tenantId, UUID id, String number, String method,
            String reference) {
        jdbc.update("INSERT INTO billing_payment (id, tenant_id, number, branch_id, member_id,"
                + " method, reference, amount, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, 100, now())",
                id, tenantId, number, colombo, nimal, method, reference);
    }

    private static void assertViolates(Runnable insert, String constraint) {
        assertThatThrownBy(insert::run).isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining(constraint);
    }

    private int businessYear() {
        return LocalDate.now(clock.withZone(defaultBusinessZone)).getYear();
    }

    // ---- Entities and repositories -----------------------------------------------------------

    @Test
    void savesAnInvoiceWithItsLinesAndFindsItOnlyInItsTenant() {
        UUID id = saveInvoice(atlas, "INV-2026-000001");

        inTenant(atlas, () -> {
            Invoice invoice = invoices.findByIdAndTenantId(id, atlas).orElseThrow();
            assertThat(invoice.getStatus()).isEqualTo(InvoiceStatus.ISSUED);
            assertThat(invoice.getSubtotal()).isEqualTo(Money.of("3100"));
            assertThat(invoice.getDiscountTotal()).isEqualTo(Money.of("250"));
            assertThat(invoice.getTaxTotal()).isEqualTo(Money.of("337.50"));
            assertThat(invoice.getTotal()).isEqualTo(Money.of("3187.50"));
            assertThat(invoice.balanceDue()).isEqualTo(Money.of("3187.50"));
            assertThat(invoice.getTenantId()).isEqualTo(atlas);
            assertThat(invoice.getItems()).extracting(i -> i.getLineNo(), i -> i.getLineTotal())
                    .containsExactly(
                            tuple(1, Money.of("2587.50")),
                            tuple(2, Money.of("600")));
            assertThat(invoice.getItems()).allMatch(i -> atlas.equals(i.getTenantId()));
            return null;
        });
        assertThat(inTenant(pulse, () -> invoices.findByIdAndTenantId(id, pulse))).isEmpty();
    }

    @Test
    void fullyDiscountedInvoiceIsPaidStraightAway() {
        UUID id = inTenant(atlas, () -> invoices.save(newInvoice("INV-2026-000001", List.of(
                line("Trial", 1, "1000", DiscountType.PERCENT, "100", "15")))).getId());

        Invoice invoice = inTenant(atlas, () -> invoices.findByIdAndTenantId(id, atlas))
                .orElseThrow();
        assertThat(invoice.getTotal()).isEqualTo(Money.ZERO);
        assertThat(invoice.getStatus()).isEqualTo(InvoiceStatus.PAID);
    }

    @Test
    void paymentsRaiseTheAmountPaidAndShowOnTheInvoice() {
        UUID invoiceId = saveInvoice(atlas, "INV-2026-000001");
        UUID paymentId = UUID.randomUUID();

        inTenant(atlas, () -> {
            Invoice invoice = invoices.findForUpdate(atlas, List.of(invoiceId)).get(0);
            invoice.applyPayment(Money.of("1000"));
            Payment payment = new Payment(paymentId, "RCPT-2026-000001", colombo, nimal,
                    PaymentMethod.CASH, null, Money.of("1000"), null, NOW);
            payment.allocate(invoiceId, Money.of("1000"));
            return payments.save(payment);
        });

        inTenant(atlas, () -> {
            Invoice invoice = invoices.findByIdAndTenantId(invoiceId, atlas).orElseThrow();
            assertThat(invoice.getStatus()).isEqualTo(InvoiceStatus.PARTIALLY_PAID);
            assertThat(invoice.getAmountPaid()).isEqualTo(Money.of("1000"));
            assertThat(invoice.balanceDue()).isEqualTo(Money.of("2187.50"));

            Payment payment = payments.findByIdAndTenantId(paymentId, atlas).orElseThrow();
            assertThat(payment.getAllocations()).singleElement()
                    .satisfies(a -> assertThat(a.getInvoiceId()).isEqualTo(invoiceId));
            assertThat(payment.allocatedTotal()).isEqualTo(payment.getAmount());

            assertThat(payments.findByInvoice(atlas, invoiceId)).singleElement()
                    .satisfies(row -> {
                        assertThat(row.paymentId()).isEqualTo(paymentId);
                        assertThat(row.number()).isEqualTo("RCPT-2026-000001");
                        assertThat(row.method()).isEqualTo(PaymentMethod.CASH);
                        assertThat(row.amount()).isEqualByComparingTo("1000");
                    });
            assertThat(payments.findByInvoice(pulse, invoiceId)).isEmpty();
            return null;
        });
    }

    @Test
    void sumsOpenInvoicesIntoTheMemberBalance() {
        saveInvoice(atlas, "INV-2026-000001");
        saveInvoice(atlas, "INV-2026-000002");
        // Paid straight away (fully discounted), so not open.
        inTenant(atlas, () -> invoices.save(newInvoice("INV-2026-000003", List.of(
                line("Trial", 1, "500", DiscountType.AMOUNT, "500", "0")))).getId());

        BalanceRow overdue = inTenant(atlas,
                () -> invoices.balance(atlas, nimal, DUE_ON.plusDays(1)));
        assertThat(overdue.openInvoiceCount()).isEqualTo(2);
        assertThat(overdue.outstanding()).isEqualByComparingTo("6375.00");
        assertThat(overdue.overdueAmount()).isEqualByComparingTo("6375.00");
        assertThat(overdue.oldestDueDate()).isEqualTo(DUE_ON);

        BalanceRow onTime = inTenant(atlas, () -> invoices.balance(atlas, nimal, DUE_ON));
        assertThat(onTime.overdueAmount()).isEqualByComparingTo("0");

        BalanceRow none = inTenant(pulse, () -> invoices.balance(pulse, nimal, DUE_ON));
        assertThat(none.openInvoiceCount()).isZero();
        assertThat(none.outstanding()).isEqualByComparingTo("0");
        assertThat(none.oldestDueDate()).isNull();
    }

    // ---- Constraints -------------------------------------------------------------------------

    @Test
    void anInvoiceCanNeverBePaidMoreThanItsTotal() {
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-1", "100", "100.01",
                "PAID"), "ck_billing_invoice_not_overpaid");
    }

    @Test
    void theStatusMustAgreeWithTheAmounts() {
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-1", "100", "0",
                "PAID"), "ck_billing_invoice_status_amounts");
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-2", "100", "100",
                "PARTIALLY_PAID"), "ck_billing_invoice_status_amounts");
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-3", "0", "0",
                "ISSUED"), "ck_billing_invoice_status_amounts");
    }

    @Test
    void amountsCannotBeNegative() {
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-1", "-1", "0",
                "ISSUED"), "ck_billing_invoice_amounts");
    }

    @Test
    void invoiceAndReceiptNumbersAreUniquePerTenant() {
        insertInvoice(atlas, UUID.randomUUID(), "INV-2026-000001", "100", "0", "ISSUED");
        insertInvoice(pulse, UUID.randomUUID(), "INV-2026-000001", "100", "0", "ISSUED");
        assertViolates(() -> insertInvoice(atlas, UUID.randomUUID(), "INV-2026-000001", "100",
                "0", "ISSUED"), "uq_billing_invoice_number");

        insertPayment(atlas, UUID.randomUUID(), "RCPT-2026-000001", "CASH", null);
        insertPayment(pulse, UUID.randomUUID(), "RCPT-2026-000001", "CASH", null);
        assertViolates(() -> insertPayment(atlas, UUID.randomUUID(), "RCPT-2026-000001", "CASH",
                null), "uq_billing_payment_number");
    }

    @Test
    void linesMustAddUpAndBelongToAnInvoiceOfTheirTenant() {
        UUID invoiceId = UUID.randomUUID();
        insertInvoice(atlas, invoiceId, "INV-1", "115", "0", "ISSUED");

        insertItem(atlas, invoiceId, 1, "15.00");
        assertViolates(() -> insertItem(atlas, invoiceId, 2, "15.01"),
                "ck_billing_invoice_item_maths");
        assertViolates(() -> insertItem(pulse, invoiceId, 2, "15.00"),
                "fk_billing_invoice_item_invoice");
    }

    @Test
    void paymentsCanOnlyPayInvoicesOfTheirTenant() {
        UUID atlasInvoice = UUID.randomUUID();
        UUID pulsePayment = UUID.randomUUID();
        insertInvoice(atlas, atlasInvoice, "INV-1", "100", "0", "ISSUED");
        insertPayment(pulse, pulsePayment, "RCPT-1", "CASH", null);

        assertViolates(() -> jdbc.update("INSERT INTO billing_payment_allocation (id, tenant_id,"
                + " payment_id, invoice_id, amount) VALUES (?, ?, ?, ?, 100)", UUID.randomUUID(),
                pulse, pulsePayment, atlasInvoice), "fk_billing_allocation_invoice");
    }

    @Test
    void nonCashPaymentsNeedReference() {
        assertViolates(() -> insertPayment(atlas, UUID.randomUUID(), "RCPT-1", "CARD", " "),
                "ck_billing_payment_reference");
        insertPayment(atlas, UUID.randomUUID(), "RCPT-2", "CARD", "AUTH 448812");
    }

    // ---- Idempotency keys --------------------------------------------------------------------

    @Test
    void idempotencyKeyIsClaimedOncePerTenantForOneDay() {
        UUID key = UUID.randomUUID();
        UUID firstPayment = UUID.randomUUID();

        assertThat(inTenant(atlas, () -> {
            boolean claimed = keys.claim(atlas, key, "a".repeat(64), firstPayment, NOW);
            insertPayment(atlas, firstPayment, "RCPT-1", "CASH", null);
            return claimed;
        })).isTrue();

        assertThat(inTenant(atlas, () -> keys.claim(atlas, key, "b".repeat(64),
                UUID.randomUUID(), NOW.plusSeconds(60)))).isFalse();
        assertThat(keys.find(atlas, key)).hasValueSatisfying(stored -> {
            assertThat(stored.requestHash()).isEqualTo("a".repeat(64));
            assertThat(stored.paymentId()).isEqualTo(firstPayment);
        });
        assertThat(keys.find(pulse, key)).isEmpty();

        // A day later the key is forgotten and can be claimed again.
        UUID laterPayment = UUID.randomUUID();
        assertThat(inTenant(atlas, () -> {
            boolean claimed = keys.claim(atlas, key, "c".repeat(64), laterPayment,
                    NOW.plus(IdempotencyKeyStore.RETENTION).plusSeconds(1));
            insertPayment(atlas, laterPayment, "RCPT-2", "CASH", null);
            return claimed;
        })).isTrue();
        assertThat(keys.find(atlas, key).orElseThrow().paymentId()).isEqualTo(laterPayment);
    }

    @Test
    void claimWithoutItsPaymentFailsAtCommitAndLeavesNoKey() {
        UUID key = UUID.randomUUID();

        assertThatThrownBy(() -> inTenant(atlas,
                () -> keys.claim(atlas, key, "a".repeat(64), UUID.randomUUID(), NOW)))
                .hasStackTraceContaining("fk_billing_idempotency_payment");
        assertThat(keys.find(atlas, key)).isEmpty();
    }

    // ---- Concurrency -------------------------------------------------------------------------

    @Test
    void lockedInvoiceMakesTheNextPaymentWait() throws Exception {
        UUID invoiceId = saveInvoice(atlas, "INV-2026-000001");
        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);

        Future<?> first = pool.submit(() -> inTenant(atlas, () -> {
            invoices.findForUpdate(atlas, List.of(invoiceId)).get(0)
                    .applyPayment(Money.of("3000"));
            locked.countDown();
            await(release);
            return null;
        }));
        assertThat(locked.await(30, TimeUnit.SECONDS)).isTrue();

        Future<Money> second = pool.submit(() -> inTenant(atlas,
                () -> invoices.findForUpdate(atlas, List.of(invoiceId)).get(0).balanceDue()));
        Thread.sleep(500);
        assertThat(second.isDone()).as("the second lock waits for the first").isFalse();

        release.countDown();
        first.get(30, TimeUnit.SECONDS);
        // It sees the balance after the first payment.
        assertThat(second.get(30, TimeUnit.SECONDS)).isEqualTo(Money.of("187.50"));
    }

    @Test
    void twoInvoicesCreatedAtTheSameMomentGetDifferentNumbers() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            results.add(pool.submit(() -> {
                await(start);
                return inTenant(atlas, () -> {
                    Invoice invoice = newInvoice(sequences.next("INV"), docLines());
                    em.persist(invoice);
                    return invoice.getNumber();
                });
            }));
        }
        start.countDown();

        Set<String> numbers = Set.of(results.get(0).get(30, TimeUnit.SECONDS),
                results.get(1).get(30, TimeUnit.SECONDS));
        int year = businessYear();
        assertThat(numbers).containsExactlyInAnyOrder("INV-" + year + "-000001",
                "INV-" + year + "-000002");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM billing_invoice WHERE tenant_id = ?",
                Integer.class, atlas)).isEqualTo(2);
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(30, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
