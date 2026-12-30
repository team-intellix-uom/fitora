package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;

/** One gym never sees or pays another gym's invoices or payments (always 404). */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class PaymentTenantIsolationTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    private String atlasInvoice;
    private String atlasPayment;
    private String pulseInvoice;

    @BeforeEach
    void data() {
        atlasInvoice = createInvoice(owner(), nimal.id(), ISSUE, DUE, "1000").path("id").asText();
        atlasPayment = payCash(owner(), nimal.id(), atlasInvoice, "100").path("id").asText();
        pulseInvoice = createInvoice(pulse("OWNER"), sameera.id(), ISSUE, DUE, "1000").path("id")
                .asText();
    }

    @Test
    void anotherGymsInvoiceCantBePaid() {
        // With the gym's own member, the other gym's invoice is unknown.
        assertProblem(pay(pulse("OWNER"), UUID.randomUUID(), paymentBody(sameera.id(), "CASH",
                100, null, allocation(atlasInvoice, 100))), HttpStatus.NOT_FOUND,
                "INVOICE_NOT_FOUND");
        // With the other gym's member, that member is unknown first.
        assertProblem(pay(pulse("OWNER"), UUID.randomUUID(), paymentBody(nimal.id(), "CASH",
                100, null, allocation(atlasInvoice, 100))), HttpStatus.NOT_FOUND,
                "MEMBER_NOT_FOUND");
        assertThat(amountPaid(atlasInvoice)).isEqualByComparingTo("100");
    }

    @Test
    void anotherGymsPaymentIsNotFound() {
        assertProblem(get(pulse("OWNER"), PAYMENTS + "/" + atlasPayment), HttpStatus.NOT_FOUND,
                "PAYMENT_NOT_FOUND");
        ok(get(owner(), PAYMENTS + "/" + atlasPayment));
    }

    @Test
    void listsShowOnlyTheGymsOwnPayments() {
        String pulsePayment = payCash(pulse("OWNER"), sameera.id(), pulseInvoice, "100")
                .path("id").asText();

        assertThat(values(ok(get(pulse("OWNER"), PAYMENTS)).path("content"), "id"))
                .containsExactly(pulsePayment);
        for (String query : new String[] {"?search=RCPT-2026-000001", "?search=nimal",
                "?memberId=" + nimal.id()}) {
            assertThat(values(ok(get(pulse("OWNER"), PAYMENTS + query)).path("content"), "id"))
                    .doesNotContain(atlasPayment);
        }
        assertProblem(get(pulse("OWNER"), PAYMENTS + "?branchId=" + COLOMBO),
                HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND");
    }

    @Test
    void theInvoiceShowsOnlyItsOwnGymsPayments() {
        assertProblem(get(pulse("OWNER"), INVOICES + "/" + atlasInvoice), HttpStatus.NOT_FOUND,
                "INVOICE_NOT_FOUND");
        assertThat(values(ok(get(owner(), INVOICES + "/" + atlasInvoice)).path("payments"),
                "paymentId")).containsExactly(atlasPayment);
    }
}
