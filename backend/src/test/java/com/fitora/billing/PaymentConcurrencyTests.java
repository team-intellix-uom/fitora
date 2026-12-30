package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Payments that arrive at the same moment: the invoice row lock makes them take turns, so an
 * invoice is never paid more than its total, and two retries with one key record one payment.
 */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class PaymentConcurrencyTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    private final ExecutorService pool = Executors.newFixedThreadPool(2);

    /** 3187.50. */
    private String invoice;

    @BeforeEach
    void invoice() {
        invoice = createInvoice(owner(), nimal.id(), ISSUE, DUE).path("id").asText();
    }

    @AfterEach
    void stopPool() {
        pool.shutdownNow();
    }

    /** Sends both at once (released together by a latch) and returns their responses. */
    private List<ResponseEntity<JsonNode>> together(Callable<ResponseEntity<JsonNode>> first,
            Callable<ResponseEntity<JsonNode>> second) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        List<Future<ResponseEntity<JsonNode>>> futures = new ArrayList<>();
        for (Callable<ResponseEntity<JsonNode>> call : List.of(first, second)) {
            futures.add(pool.submit(() -> {
                assertThat(start.await(30, TimeUnit.SECONDS)).isTrue();
                return call.call();
            }));
        }
        start.countDown();
        List<ResponseEntity<JsonNode>> responses = new ArrayList<>();
        for (Future<ResponseEntity<JsonNode>> future : futures) {
            responses.add(future.get(60, TimeUnit.SECONDS));
        }
        return responses;
    }

    private Map<String, Object> cash(String amount) {
        return paymentBody(nimal.id(), "CASH", new java.math.BigDecimal(amount), null,
                allocation(invoice, new java.math.BigDecimal(amount)));
    }

    private static List<String> codes(List<ResponseEntity<JsonNode>> responses) {
        return responses.stream()
                .map(r -> r.getStatusCode() == HttpStatus.CREATED ? "201"
                        : r.getStatusCode().value() + " " + r.getBody().path("code").asText())
                .toList();
    }

    @Test
    void twoFullPaymentsAtOnceRecordOnlyOne() throws Exception {
        List<ResponseEntity<JsonNode>> responses = together(
                () -> pay(owner(), UUID.randomUUID(), cash("3187.50")),
                () -> pay(atlas("RECEPTIONIST"), UUID.randomUUID(), cash("3187.50")));

        assertThat(codes(responses)).containsExactlyInAnyOrder("201",
                "422 INVOICE_ALREADY_PAID");
        assertThat(amountPaid(invoice)).isEqualByComparingTo("3187.50");
        assertThat(countRows("billing_payment")).isEqualTo(1);
        assertThat(countRows("billing_payment_allocation")).isEqualTo(1);
    }

    @Test
    void twoPartPaymentsThatTogetherOverpayRecordOnlyOne() throws Exception {
        List<ResponseEntity<JsonNode>> responses = together(
                () -> pay(owner(), UUID.randomUUID(), cash("2000")),
                () -> pay(owner(), UUID.randomUUID(), cash("2000")));

        assertThat(codes(responses)).containsExactlyInAnyOrder("201",
                "422 PAYMENT_EXCEEDS_BALANCE");
        assertThat(amountPaid(invoice)).isEqualByComparingTo("2000");
        JsonNode refused = responses.stream().filter(r -> r.getStatusCode().value() == 422)
                .findFirst().orElseThrow().getBody();
        // The second saw the balance after the first payment.
        assertThat(refused.path("balanceDue").decimalValue()).isEqualByComparingTo("1187.50");
    }

    @Test
    void twoPaymentsThatFitBothGoThrough() throws Exception {
        List<ResponseEntity<JsonNode>> responses = together(
                () -> pay(owner(), UUID.randomUUID(), cash("1000")),
                () -> pay(owner(), UUID.randomUUID(), cash("2187.50")));

        assertThat(codes(responses)).containsExactly("201", "201");
        assertThat(amountPaid(invoice)).isEqualByComparingTo("3187.50");
        assertThat(responses.stream().map(r -> r.getBody().path("number").asText()))
                .containsExactlyInAnyOrder("RCPT-2026-000001", "RCPT-2026-000002");
        assertThat(ok(get(owner(), INVOICES + "/" + invoice)).path("status").asText())
                .isEqualTo("PAID");
    }

    @Test
    void twoRetriesWithOneKeyAtOnceRecordOnePayment() throws Exception {
        UUID key = UUID.randomUUID();

        List<ResponseEntity<JsonNode>> responses = together(
                () -> pay(owner(), key, cash("1000")),
                () -> pay(owner(), key, cash("1000")));

        assertThat(codes(responses)).containsExactly("201", "201");
        assertThat(responses.get(0).getBody().path("id"))
                .isEqualTo(responses.get(1).getBody().path("id"));
        assertThat(responses.stream()
                .filter(r -> "true".equals(r.getHeaders().getFirst("Idempotent-Replayed"))))
                .hasSize(1);
        assertThat(countRows("billing_payment")).isEqualTo(1);
        assertThat(amountPaid(invoice)).isEqualByComparingTo("1000");
    }

    @Test
    void twoDifferentRequestsWithOneKeyAtOnceRecordOne() throws Exception {
        UUID key = UUID.randomUUID();

        List<ResponseEntity<JsonNode>> responses = together(
                () -> pay(owner(), key, cash("1000")),
                () -> pay(owner(), key, cash("500")));

        assertThat(codes(responses)).containsExactlyInAnyOrder("201",
                "409 IDEMPOTENCY_KEY_CONFLICT");
        assertThat(countRows("billing_payment")).isEqualTo(1);
    }
}
