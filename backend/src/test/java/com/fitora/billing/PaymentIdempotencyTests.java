package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * {@code Idempotency-Key} on {@code POST /payments}: a retry never pays twice, a different
 * request with a used key is refused, and a failed request doesn't use up its key.
 */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class PaymentIdempotencyTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    private String invoice;

    @BeforeEach
    void invoice() {
        invoice = createInvoice(owner(), nimal.id(), ISSUE, DUE, "15000").path("id").asText();
    }

    private Map<String, Object> body(Object amount) {
        return paymentBody(nimal.id(), "CARD", amount, "AUTH 448812",
                allocation(invoice, amount));
    }

    @Test
    void theSameKeyAndBodyReplayTheFirstPayment() {
        UUID key = UUID.randomUUID();
        JsonNode first = created(pay(owner(), key, body(7500)));

        ResponseEntity<JsonNode> retry = pay(owner(), key, body(7500));

        JsonNode replayed = created(retry);
        assertThat(retry.getHeaders().getFirst("Idempotent-Replayed")).isEqualTo("true");
        assertThat(replayed).isEqualTo(first);
        assertThat(countRows("billing_payment")).isEqualTo(1);
        assertThat(amountPaid(invoice)).isEqualByComparingTo("7500");
    }

    @Test
    void theSameAmountWrittenDifferentlyIsTheSameRequest() {
        UUID key = UUID.randomUUID();
        created(pay(owner(), key, body(7500)));
        Map<String, Object> sameMeaning = paymentBody(nimal.id(), "CARD", 7500.00,
                " AUTH 448812 ", allocation(invoice, 7500.0));

        ResponseEntity<JsonNode> retry = pay(owner(), key, sameMeaning);

        assertThat(retry.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(retry.getHeaders().getFirst("Idempotent-Replayed")).isEqualTo("true");
        assertThat(countRows("billing_payment")).isEqualTo(1);
    }

    @Test
    void theSameKeyWithDifferentBodyIsConflict() {
        UUID key = UUID.randomUUID();
        created(pay(owner(), key, body(7500)));

        assertProblem(pay(owner(), key, body(5000)), HttpStatus.CONFLICT,
                "IDEMPOTENCY_KEY_CONFLICT");
        assertProblem(pay(owner(), key, paymentBody(nimal.id(), "CASH", 7500, null,
                allocation(invoice, 7500))), HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_CONFLICT");
        assertThat(countRows("billing_payment")).isEqualTo(1);
        assertThat(amountPaid(invoice)).isEqualByComparingTo("7500");
    }

    @Test
    void replayWorksEvenOnceTheInvoiceIsPaid() {
        UUID key = UUID.randomUUID();
        JsonNode first = created(pay(owner(), key, body(15000)));

        // Paying again would be INVOICE_ALREADY_PAID; the retry gets its payment back instead.
        assertThat(created(pay(owner(), key, body(15000)))).isEqualTo(first);
    }

    @Test
    void failedRequestDoesNotUseUpItsKey() {
        UUID key = UUID.randomUUID();
        assertProblem(pay(owner(), key, body(15000.01)), HttpStatus.UNPROCESSABLE_ENTITY,
                "PAYMENT_EXCEEDS_BALANCE");
        assertProblem(pay(owner().at(null), key, body(100)), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");

        // Fixed and sent again with the same key: recorded.
        ResponseEntity<JsonNode> fixed = pay(owner(), key, body(15000));
        created(fixed);
        assertThat(fixed.getHeaders().containsKey("Idempotent-Replayed")).isFalse();
        assertThat(countRows("billing_idempotency_key")).isEqualTo(1);
    }

    @Test
    void keyIsForgottenAfterOneDay() {
        UUID key = UUID.randomUUID();
        JsonNode first = created(pay(owner(), key, body(5000)));

        clock.set(NOW.plusSeconds(24 * 3600 - 1));
        assertThat(created(pay(owner(), key, body(5000))).path("id"))
                .isEqualTo(first.path("id"));

        clock.set(NOW.plusSeconds(24 * 3600 + 1));
        JsonNode later = created(pay(owner(), key, body(5000)));
        assertThat(later.path("id")).isNotEqualTo(first.path("id"));
        assertThat(countRows("billing_payment")).isEqualTo(2);
        assertThat(amountPaid(invoice)).isEqualByComparingTo("10000");
    }

    @Test
    void eachGymHasItsOwnKeys() {
        UUID key = UUID.randomUUID();
        created(pay(owner(), key, body(100)));
        String pulseInvoice = createInvoice(pulse("OWNER"), sameera.id(), ISSUE, DUE, "100")
                .path("id").asText();

        ResponseEntity<JsonNode> pulse = pay(pulse("OWNER"), key, paymentBody(sameera.id(),
                "CASH", 100, null, allocation(pulseInvoice, 100)));

        assertThat(created(pulse).path("number").asText()).isEqualTo("RCPT-2026-000001");
        assertThat(pulse.getHeaders().containsKey("Idempotent-Replayed")).isFalse();
    }
}
