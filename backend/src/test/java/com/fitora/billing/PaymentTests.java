package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApiStatus;

/** {@code POST /payments}: allocation, partial payments and every refusal (docs/api/billing.md). */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class PaymentTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    /** Nimal's invoices: 15000.00 and 2587.50. */
    private String membership;
    private String locker;

    @BeforeEach
    void invoices() {
        membership = createInvoice(owner(), nimal.id(), ISSUE, DUE, "15000").path("id").asText();
        locker = createInvoice(owner(), nimal.id(), ISSUE, DUE, "2587.50").path("id").asText();
    }

    private ResponseEntity<JsonNode> pay(Map<String, Object> body) {
        return pay(owner(), UUID.randomUUID(), body);
    }

    private static Map<String, Object> cash(UUID memberId, Object amount,
            Map<String, Object> allocation) {
        return paymentBody(memberId, "CASH", amount, null, allocation);
    }

    @Test
    void recordsTheDocExampleSplitOverTwoInvoices() {
        ResponseEntity<JsonNode> response = pay(paymentBody(nimal.id(), "CARD", 7500.0,
                "AUTH 448812", allocation(membership, 5000.0), allocation(locker, 2500.0)));

        JsonNode payment = created(response);
        assertThat(response.getHeaders().getLocation()).hasToString(
                http.getRootUri() + PAYMENTS + "/" + payment.path("id").asText());
        assertThat(response.getHeaders().containsKey("Idempotent-Replayed")).isFalse();
        assertThat(payment.path("number").asText()).isEqualTo("RCPT-2026-000001");
        assertThat(payment.path("member").path("fullName").asText()).isEqualTo("Nimal Perera");
        assertThat(payment.path("member").path("memberNumber").asText()).isEqualTo("MEM-000012");
        assertThat(payment.path("branchId").asText()).isEqualTo(COLOMBO.toString());
        assertThat(payment.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(payment.path("method").asText()).isEqualTo("CARD");
        assertThat(payment.path("reference").asText()).isEqualTo("AUTH 448812");
        assertThat(payment.path("amount").decimalValue()).isEqualByComparingTo("7500.00");
        assertThat(payment.path("paidAt").asText()).isEqualTo("2026-12-24T04:00:00Z");
        assertThat(payment.path("receiptPdfUrl").asText())
                .isEqualTo("/payments/" + payment.path("id").asText() + "/receipt.pdf");
        assertThat(values(payment.path("allocations"), "invoiceNumber"))
                .containsExactly("INV-2026-000001", "INV-2026-000002");
        assertThat(values(payment.path("allocations"), "amount"))
                .containsExactly("5000.0", "2500.0");

        JsonNode first = ok(get(owner(), INVOICES + "/" + membership));
        assertThat(first.path("status").asText()).isEqualTo("PARTIALLY_PAID");
        assertThat(first.path("amountPaid").decimalValue()).isEqualByComparingTo("5000");
        assertThat(first.path("balanceDue").decimalValue()).isEqualByComparingTo("10000");
        JsonNode ref = first.path("payments").get(0);
        assertThat(ref.path("paymentId").asText()).isEqualTo(payment.path("id").asText());
        assertThat(ref.path("number").asText()).isEqualTo("RCPT-2026-000001");
        assertThat(ref.path("method").asText()).isEqualTo("CARD");
        assertThat(ref.path("amount").decimalValue()).isEqualByComparingTo("5000");

        // The same receipt comes back from the detail endpoint.
        assertThat(ok(get(owner(), PAYMENTS + "/" + payment.path("id").asText())))
                .isEqualTo(payment);
    }

    @Test
    void partialPaymentsAddUpUntilTheInvoiceIsPaid() {
        payCash(owner(), nimal.id(), locker, "1000");
        assertThat(ok(get(owner(), INVOICES + "/" + locker)).path("status").asText())
                .isEqualTo("PARTIALLY_PAID");
        JsonNode second = payCash(owner(), nimal.id(), locker, "1587.50");
        assertThat(second.path("number").asText()).isEqualTo("RCPT-2026-000002");

        JsonNode invoice = ok(get(owner(), INVOICES + "/" + locker));
        assertThat(invoice.path("status").asText()).isEqualTo("PAID");
        assertThat(invoice.path("balanceDue").decimalValue()).isEqualByComparingTo("0");
        assertThat(invoice.path("overdue").asBoolean()).isFalse();
        assertThat(values(invoice.path("payments"), "number"))
                .containsExactly("RCPT-2026-000001", "RCPT-2026-000002");

        JsonNode balance = ok(get(owner(), "/api/v1/members/" + nimal.id() + "/balance"));
        assertThat(balance.path("outstanding").decimalValue()).isEqualByComparingTo("15000");
        assertThat(balance.path("openInvoiceCount").asInt()).isEqualTo(1);
    }

    @Test
    void receiptsAreNumberedPerGym() {
        String pulseInvoice = createInvoice(pulse("OWNER"), sameera.id(), ISSUE, DUE, "100")
                .path("id").asText();
        payCash(owner(), nimal.id(), locker, "100");

        assertThat(payCash(pulse("OWNER"), sameera.id(), pulseInvoice, "100").path("number")
                .asText()).isEqualTo("RCPT-2026-000001");
    }

    @Test
    void neverPaysMoreThanTheBalance() {
        JsonNode problem = assertProblem(pay(cash(nimal.id(), 2587.51,
                allocation(locker, 2587.51))), HttpStatus.UNPROCESSABLE_ENTITY,
                "PAYMENT_EXCEEDS_BALANCE");
        assertThat(problem.path("invoiceId").asText()).isEqualTo(locker);
        assertThat(problem.path("balanceDue").decimalValue()).isEqualByComparingTo("2587.50");

        payCash(owner(), nimal.id(), locker, "2587.50");
        assertProblem(pay(cash(nimal.id(), 1, allocation(locker, 1))),
                HttpStatus.UNPROCESSABLE_ENTITY, "INVOICE_ALREADY_PAID");
        assertThat(amountPaid(locker)).isEqualByComparingTo("2587.50");
        assertThat(countRows("billing_payment")).isEqualTo(1);
    }

    @Test
    void allocationsMustAddUpToTheAmount() {
        JsonNode problem = assertProblem(pay(paymentBody(nimal.id(), "CASH", 7500, null,
                allocation(membership, 5000), allocation(locker, 2000))),
                HttpStatus.UNPROCESSABLE_ENTITY, "ALLOCATION_MISMATCH");
        assertThat(problem.path("allocated").decimalValue()).isEqualByComparingTo("7000");
        assertThat(countRows("billing_payment")).isZero();
    }

    @Test
    void everyInvoiceMustBeThePayingMembers() {
        String kasunInvoice = createInvoice(owner(), kasun.id(), ISSUE, DUE, "100").path("id")
                .asText();

        assertProblem(pay(paymentBody(nimal.id(), "CASH", 200, null, allocation(locker, 100),
                allocation(kasunInvoice, 100))), HttpStatus.UNPROCESSABLE_ENTITY,
                "INVOICE_MEMBER_MISMATCH");
        // Nothing of the first allocation was applied.
        assertThat(amountPaid(locker)).isEqualByComparingTo("0");
    }

    @Test
    void unknownMembersAndInvoicesAreNotFound() {
        assertProblem(pay(cash(UUID.randomUUID(), 100, allocation(locker, 100))),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(pay(cash(nimal.id(), 100, allocation(UUID.randomUUID(), 100))),
                HttpStatus.NOT_FOUND, "INVOICE_NOT_FOUND");
    }

    @Test
    void reportsEveryFieldProblemAtOnce() {
        Map<String, Object> body = paymentBody(null, null, 0.005, "r".repeat(101),
                allocation(null, 0), allocation(locker, 1.5), allocation(locker, -1));

        JsonNode problem = assertProblem(pay(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "memberId:REQUIRED",
                "method:REQUIRED",
                "amount:INVALID_FORMAT",
                "reference:TOO_LONG",
                "allocations[0].invoiceId:REQUIRED",
                "allocations[0].amount:OUT_OF_RANGE",
                "allocations[2].invoiceId:INVALID",
                "allocations[2].amount:OUT_OF_RANGE");
    }

    @Test
    void referenceIsRequiredForEveryMethodButCash() {
        for (String method : List.of("CARD", "BANK_TRANSFER", "ONLINE")) {
            JsonNode problem = assertProblem(pay(paymentBody(nimal.id(), method, 100, "  ",
                    allocation(locker, 100))), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
            assertThat(fieldErrors(problem)).containsExactly("reference:REQUIRED");
        }
        JsonNode cash = created(pay(paymentBody(nimal.id(), "CASH", 100, "  ",
                allocation(locker, 100))));
        assertThat(cash.path("reference").isNull()).isTrue();
    }

    @Test
    void needsAllocations() {
        assertThat(fieldErrors(assertProblem(pay(paymentBody(nimal.id(), "CASH", 100, null)),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactly("allocations:TOO_SHORT");

        Map<String, Object> noList = new HashMap<>(cash(nimal.id(), 100, allocation(locker, 100)));
        noList.put("allocations", null);
        assertThat(fieldErrors(assertProblem(pay(noList), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED"))).containsExactly("allocations:REQUIRED");

        @SuppressWarnings("unchecked")
        Map<String, Object>[] many = Collections.nCopies(51, allocation(locker, 1))
                .toArray(Map[]::new);
        assertThat(fieldErrors(assertProblem(pay(paymentBody(nimal.id(), "CASH", 51, null,
                many)), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactly("allocations:TOO_LONG");
    }

    @Test
    void unknownMethodIsFormatError() {
        assertThat(fieldErrors(assertProblem(pay(paymentBody(nimal.id(), "CHEQUE", 100, "1",
                allocation(locker, 100))), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactly("method:INVALID_FORMAT");
    }

    @Test
    void needsIdempotencyKeyThatIsUuid() {
        Map<String, Object> body = cash(nimal.id(), 100, allocation(locker, 100));

        assertProblem(pay(owner(), null, body), HttpStatus.BAD_REQUEST,
                "IDEMPOTENCY_KEY_REQUIRED");
        assertProblem(pay(owner(), " ", body), HttpStatus.BAD_REQUEST,
                "IDEMPOTENCY_KEY_REQUIRED");
        assertProblem(pay(owner(), "attempt-1", body), HttpStatus.BAD_REQUEST,
                "IDEMPOTENCY_KEY_REQUIRED");
        assertThat(countRows("billing_payment")).isZero();
    }

    @Test
    void needsBranchOfThisGym() {
        Map<String, Object> body = cash(nimal.id(), 100, allocation(locker, 100));

        assertProblem(pay(owner().at(null), UUID.randomUUID(), body), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        assertProblem(pay(owner().at(KANDY), UUID.randomUUID(), body), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");

        JsonNode payment = created(pay(owner().at(NUGEGODA), UUID.randomUUID(), body));
        assertThat(payment.path("branchName").asText()).isEqualTo("Nugegoda");
    }

    @Test
    void checksFieldsThenBranchThenSumThenMemberThenInvoices() {
        Map<String, Object> wrongSum = cash(UUID.randomUUID(), 100,
                allocation(UUID.randomUUID(), 50));

        assertProblem(pay(owner().at(null), UUID.randomUUID(), paymentBody(null, "CASH", 100,
                null, allocation(locker, 100))), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertProblem(pay(owner().at(null), UUID.randomUUID(), wrongSum), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        assertProblem(pay(wrongSum), HttpStatus.UNPROCESSABLE_ENTITY, "ALLOCATION_MISMATCH");
        assertProblem(pay(cash(UUID.randomUUID(), 50, allocation(UUID.randomUUID(), 50))),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void anArchivedMembersExistingInvoicesCanStillBePaid() {
        members.setStatus(nimal.id(), MemberApiStatus.ARCHIVED);

        JsonNode payment = payCash(owner(), nimal.id(), locker, "2587.50");

        assertThat(payment.path("member").path("id").asText()).isEqualTo(nimal.id().toString());
        assertThat(ok(get(owner(), INVOICES + "/" + locker)).path("status").asText())
                .isEqualTo("PAID");
        // But no new invoice.
        assertProblem(post(owner(), INVOICES, invoiceBody(nimal.id(), ISSUE, DUE, docLines())),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void ownerReceptionAndFinanceMayRecordOthersMayNot() {
        Map<String, Object> body = cash(nimal.id(), 1, allocation(membership, 1));

        created(pay(atlas("RECEPTIONIST"), UUID.randomUUID(), body));
        created(pay(atlas("FINANCE"), UUID.randomUUID(), body));
        assertProblem(pay(atlas("TRAINER"), UUID.randomUUID(), body), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
        assertProblem(pay(atlas("MEMBER"), UUID.randomUUID(), body), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
        assertThat(amountPaid(membership)).isEqualByComparingTo("2");
    }

    @Test
    void paysWithoutRounding() {
        assertThat(fieldErrors(assertProblem(pay(cash(nimal.id(), new BigDecimal("100.001"),
                allocation(locker, new BigDecimal("100.001")))), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED"))).containsExactlyInAnyOrder("amount:INVALID_FORMAT",
                "allocations[0].amount:INVALID_FORMAT");
    }
}
