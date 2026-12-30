package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code GET /payments} and {@code GET /payments/{id}} (the receipt). */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class PaymentQueryTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    /** 2026-12-23 23:50 Colombo (still the 23rd), cash, Colombo branch, Nimal. */
    private String lateCash;
    /** 2026-12-24 00:10 Colombo, card "AUTH 448812", Nugegoda branch, Nimal. */
    private String earlyCard;
    /** 2026-12-24 09:30 Colombo, bank transfer "TT-99", Colombo branch, Kasun. */
    private String transfer;

    @BeforeEach
    void payments() {
        String nimalInvoice = createInvoice(owner(), nimal.id(), ISSUE, DUE, "15000").path("id")
                .asText();
        String kasunInvoice = createInvoice(owner(), kasun.id(), ISSUE, DUE, "15000").path("id")
                .asText();

        clock.set(Instant.parse("2026-12-23T18:20:00Z"));
        lateCash = payCash(owner(), nimal.id(), nimalInvoice, "100").path("id").asText();
        clock.set(Instant.parse("2026-12-23T18:40:00Z"));
        earlyCard = created(pay(owner().at(NUGEGODA), UUID.randomUUID(), paymentBody(nimal.id(),
                "CARD", 200, "AUTH 448812", allocation(nimalInvoice, 200)))).path("id").asText();
        clock.set(NOW);
        transfer = created(pay(owner(), UUID.randomUUID(), paymentBody(kasun.id(),
                "BANK_TRANSFER", new BigDecimal("300"), "TT-99", allocation(kasunInvoice, 300))))
                .path("id").asText();
    }

    private List<String> ids(String query) {
        return values(ok(get(owner(), PAYMENTS + query)).path("content"), "id");
    }

    @Test
    void listsNewestFirstWithAllocations() {
        JsonNode page = ok(get(owner(), PAYMENTS));

        assertThat(values(page.path("content"), "id")).containsExactly(transfer, earlyCard,
                lateCash);
        JsonNode first = page.path("content").get(0);
        assertThat(first.path("member").path("fullName").asText()).isEqualTo("Kasun Silva");
        assertThat(first.path("allocations").get(0).path("invoiceNumber").asText())
                .isEqualTo("INV-2026-000002");
        assertThat(page.path("totalElements").asInt()).isEqualTo(3);
    }

    @Test
    void filtersByMethodMemberBranchAndBusinessDate() {
        assertThat(ids("?method=CASH")).containsExactly(lateCash);
        assertThat(ids("?memberId=" + kasun.id())).containsExactly(transfer);
        assertThat(ids("?branchId=" + NUGEGODA)).containsExactly(earlyCard);
        // Business dates are Asia/Colombo: 23:50 on the 23rd belongs to the 23rd.
        assertThat(ids("?from=2026-12-23&to=2026-12-23")).containsExactly(lateCash);
        assertThat(ids("?from=2026-12-24&to=2026-12-24")).containsExactly(transfer, earlyCard);
        assertThat(ids("?from=2026-12-25")).isEmpty();
    }

    @Test
    void searchesReceiptNumberReferenceAndMember() {
        assertThat(ids("?search=rcpt-2026-000001")).containsExactly(lateCash);
        assertThat(ids("?search=auth%20448")).containsExactly(earlyCard);
        assertThat(ids("?search=silva")).containsExactly(transfer);
        assertThat(ids("?search=MEM-000012")).containsExactly(earlyCard, lateCash);
        assertThat(ids("?search=nobody")).isEmpty();
    }

    @Test
    void pagesAndSorts() {
        JsonNode page = ok(get(owner(), PAYMENTS + "?sort=amount,asc&size=2&page=1"));
        assertThat(values(page.path("content"), "id")).containsExactly(transfer);
        assertThat(page.path("totalPages").asInt()).isEqualTo(2);
        assertThat(ids("?sort=number")).containsExactly(lateCash, earlyCard, transfer);

        for (String query : List.of("?sort=member", "?method=CHEQUE", "?size=0", "?from=today")) {
            assertProblem(get(owner(), PAYMENTS + query), HttpStatus.BAD_REQUEST,
                    "VALIDATION_FAILED");
        }
        assertProblem(get(owner(), PAYMENTS + "?branchId=" + KANDY), HttpStatus.NOT_FOUND,
                "BRANCH_NOT_FOUND");
    }

    @Test
    void showsReceiptOrPaymentNotFound() {
        JsonNode receipt = ok(get(owner(), PAYMENTS + "/" + earlyCard));
        assertThat(receipt.path("number").asText()).isEqualTo("RCPT-2026-000002");
        assertThat(receipt.path("reference").asText()).isEqualTo("AUTH 448812");
        assertThat(receipt.path("branchName").asText()).isEqualTo("Nugegoda");
        assertThat(receipt.path("paidAt").asText()).isEqualTo("2026-12-23T18:40:00Z");

        assertProblem(get(owner(), PAYMENTS + "/" + UUID.randomUUID()), HttpStatus.NOT_FOUND,
                "PAYMENT_NOT_FOUND");
        assertProblem(get(owner(), PAYMENTS + "/not-a-uuid"), HttpStatus.NOT_FOUND,
                "PAYMENT_NOT_FOUND");
    }

    @Test
    void ownerReceptionAndFinanceMayReadOthersMayNot() {
        for (String path : List.of(PAYMENTS, PAYMENTS + "/" + transfer)) {
            ok(get(atlas("RECEPTIONIST"), path));
            ok(get(atlas("FINANCE"), path));
            assertProblem(get(atlas("TRAINER"), path), HttpStatus.FORBIDDEN, "FORBIDDEN");
            assertProblem(get(atlas("MEMBER"), path), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
    }
}
