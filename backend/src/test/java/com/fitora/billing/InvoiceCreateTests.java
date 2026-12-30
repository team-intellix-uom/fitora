package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApiStatus;

/** {@code POST /invoices}: service invoices (docs/api/billing.md#post-invoices). */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class InvoiceCreateTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 12, 24);
    private static final LocalDate DUE = LocalDate.of(2027, 1, 7);

    private ResponseEntity<JsonNode> create(As as, Map<String, Object> body) {
        return post(as, INVOICES, body);
    }

    @Test
    void createsTheDocExampleWithItsAmounts() {
        Map<String, Object> body = invoiceBody(nimal.id(), ISSUE, DUE, docLines());
        body.put("notes", "Paid at desk");

        ResponseEntity<JsonNode> response = create(owner(), body);

        JsonNode invoice = created(response);
        assertThat(response.getHeaders().getLocation()).isNotNull()
                .hasToString(http.getRootUri() + INVOICES + "/" + invoice.path("id").asText());
        assertThat(invoice.path("number").asText()).isEqualTo("INV-2026-000001");
        assertThat(invoice.path("status").asText()).isEqualTo("ISSUED");
        assertThat(invoice.path("source").asText()).isEqualTo("SERVICE");
        assertThat(invoice.path("member").path("id").asText()).isEqualTo(nimal.id().toString());
        assertThat(invoice.path("member").path("memberNumber").asText()).isEqualTo("MEM-000012");
        assertThat(invoice.path("member").path("fullName").asText()).isEqualTo("Nimal Perera");
        assertThat(invoice.path("branchId").asText()).isEqualTo(COLOMBO.toString());
        assertThat(invoice.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(invoice.path("issueDate").asText()).isEqualTo("2026-12-24");
        assertThat(invoice.path("dueDate").asText()).isEqualTo("2027-01-07");
        assertThat(invoice.path("subtotal").decimalValue()).isEqualByComparingTo("3100.00");
        assertThat(invoice.path("discountTotal").decimalValue()).isEqualByComparingTo("250.00");
        assertThat(invoice.path("taxTotal").decimalValue()).isEqualByComparingTo("337.50");
        assertThat(invoice.path("total").decimalValue()).isEqualByComparingTo("3187.50");
        assertThat(invoice.path("amountPaid").decimalValue()).isEqualByComparingTo("0");
        assertThat(invoice.path("balanceDue").decimalValue()).isEqualByComparingTo("3187.50");
        assertThat(invoice.path("overdue").asBoolean()).isFalse();
        assertThat(invoice.path("notes").asText()).isEqualTo("Paid at desk");
        assertThat(invoice.path("payments")).isEmpty();
        assertThat(invoice.path("pdfUrl").asText())
                .isEqualTo("/invoices/" + invoice.path("id").asText() + "/pdf");
        assertThat(invoice.path("createdAt").asText()).isEqualTo("2026-12-24T04:00:00Z");

        JsonNode locker = invoice.path("items").get(0);
        assertThat(locker.path("description").asText()).isEqualTo("Locker rental (Oct)");
        assertThat(locker.path("quantity").asInt()).isEqualTo(1);
        assertThat(locker.path("unitPrice").decimalValue()).isEqualByComparingTo("2500.00");
        assertThat(locker.path("discountType").asText()).isEqualTo("PERCENT");
        assertThat(locker.path("discountValue").decimalValue()).isEqualByComparingTo("10");
        assertThat(locker.path("discountAmount").decimalValue()).isEqualByComparingTo("250.00");
        assertThat(locker.path("taxRate").decimalValue()).isEqualByComparingTo("15");
        assertThat(locker.path("lineSubtotal").decimalValue()).isEqualByComparingTo("2500.00");
        assertThat(locker.path("lineTax").decimalValue()).isEqualByComparingTo("337.50");
        assertThat(locker.path("lineTotal").decimalValue()).isEqualByComparingTo("2587.50");
        JsonNode towels = invoice.path("items").get(1);
        assertThat(towels.path("quantity").asInt()).isEqualTo(2);
        assertThat(towels.path("lineTotal").decimalValue()).isEqualByComparingTo("600.00");

        // The same invoice comes back from the detail endpoint.
        assertThat(ok(get(owner(), INVOICES + "/" + invoice.path("id").asText())))
                .isEqualTo(invoice);
    }

    @Test
    void numbersInvoicesPerGymInOrder() {
        assertThat(createInvoice(owner(), nimal.id(), ISSUE, DUE).path("number").asText())
                .isEqualTo("INV-2026-000001");
        assertThat(createInvoice(owner(), kasun.id(), ISSUE, DUE).path("number").asText())
                .isEqualTo("INV-2026-000002");
        assertThat(createInvoice(pulse("OWNER"), sameera.id(), ISSUE, DUE).path("number")
                .asText()).isEqualTo("INV-2026-000001");
    }

    @Test
    void reportsEveryFieldProblemAtOnce() {
        List<Map<String, Object>> lines = List.of(
                line("x".repeat(201), 1.5, 0, "PERCENT", 100.01, 15),
                line(" ", 0, 0.005, "AMOUNT", -1, 100.5),
                line("Towel", 2, 300, "AMOUNT", 600.01, 0),
                line(null, null, null, null, null, null));
        Map<String, Object> body = invoiceBody(null, ISSUE, ISSUE.minusDays(1), lines);
        body.put("notes", "n".repeat(501));

        JsonNode problem = assertProblem(create(owner(), body), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "memberId:REQUIRED",
                "dueDate:OUT_OF_RANGE",
                "notes:TOO_LONG",
                "lines[0].description:TOO_LONG",
                "lines[0].quantity:INVALID_FORMAT",
                "lines[0].unitPrice:OUT_OF_RANGE",
                "lines[0].discountValue:OUT_OF_RANGE",
                "lines[1].description:REQUIRED",
                "lines[1].quantity:OUT_OF_RANGE",
                "lines[1].unitPrice:INVALID_FORMAT",
                "lines[1].discountValue:OUT_OF_RANGE",
                "lines[1].taxRate:OUT_OF_RANGE",
                "lines[2].discountValue:OUT_OF_RANGE",
                "lines[3].description:REQUIRED",
                "lines[3].quantity:REQUIRED",
                "lines[3].unitPrice:REQUIRED",
                "lines[3].discountType:REQUIRED",
                "lines[3].discountValue:REQUIRED",
                "lines[3].taxRate:REQUIRED");
        assertThat(count()).isZero();
    }

    @Test
    void allowsTheEdgesOfEachRange() {
        List<Map<String, Object>> lines = List.of(
                line("d".repeat(200), 2, 300, "AMOUNT", 600, 100),
                line("Free class", 1, 1500, "PERCENT", 100, 0));
        Map<String, Object> body = invoiceBody(nimal.id(), ISSUE, ISSUE, lines);
        body.put("notes", "n".repeat(500));

        JsonNode invoice = created(create(owner(), body));

        assertThat(invoice.path("total").decimalValue()).isEqualByComparingTo("0");
        // balanceDue = 0, so it is PAID straight away (docs/api/billing.md#invoice-maths).
        assertThat(invoice.path("status").asText()).isEqualTo("PAID");
    }

    @Test
    void needsOneToFiftyLinesAndTheDates() {
        assertThat(fieldErrors(assertProblem(create(owner(), invoiceBody(nimal.id(), null, null,
                List.of())), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactlyInAnyOrder("issueDate:REQUIRED", "dueDate:REQUIRED",
                        "lines:TOO_SHORT");
        assertThat(fieldErrors(assertProblem(create(owner(), invoiceBody(nimal.id(), ISSUE, DUE,
                null)), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactly("lines:REQUIRED");

        List<Map<String, Object>> fiftyOne = new ArrayList<>(Collections.nCopies(51,
                line("Towel", 1, 300, "AMOUNT", 0, 0)));
        assertThat(fieldErrors(assertProblem(create(owner(), invoiceBody(nimal.id(), ISSUE, DUE,
                fiftyOne)), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED")))
                .containsExactly("lines:TOO_LONG");
        created(create(owner(), invoiceBody(nimal.id(), ISSUE, DUE, fiftyOne.subList(0, 50))));
    }

    @Test
    void refusesTotalTooLargeToStore() {
        JsonNode problem = assertProblem(create(owner(), invoiceBody(nimal.id(), ISSUE, DUE,
                List.of(line("Gold bar", 2, 9_000_000_000L, "AMOUNT", 0, 0)))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("lines:OUT_OF_RANGE");
    }

    @Test
    void unknownDiscountTypeIsFormatError() {
        JsonNode problem = assertProblem(create(owner(), invoiceBody(nimal.id(), ISSUE, DUE,
                List.of(line("Towel", 1, 300, "FREE", 0, 0)))), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("lines[0].discountType:INVALID_FORMAT");
    }

    @Test
    void needsBranchOfThisGym() {
        Map<String, Object> body = invoiceBody(nimal.id(), ISSUE, DUE, docLines());

        assertProblem(create(owner().at(null), body), HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
        assertProblem(create(owner().at("not-a-uuid"), body), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        assertProblem(create(owner().at(UUID.randomUUID()), body), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        // Pulse's branch, sent by an Atlas caller.
        assertProblem(create(owner().at(KANDY), body), HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
        assertThat(count()).isZero();

        JsonNode invoice = created(create(owner().at(NUGEGODA), body));
        assertThat(invoice.path("branchName").asText()).isEqualTo("Nugegoda");
    }

    @Test
    void fieldsAreCheckedBeforeTheBranchAndTheBranchBeforeTheMember() {
        Map<String, Object> invalid = invoiceBody(UUID.randomUUID(), ISSUE, DUE, List.of());
        assertProblem(create(owner().at(null), invalid), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED");

        Map<String, Object> unknownMember = invoiceBody(UUID.randomUUID(), ISSUE, DUE,
                docLines());
        assertProblem(create(owner().at(null), unknownMember), HttpStatus.BAD_REQUEST,
                "BRANCH_REQUIRED");
        assertProblem(create(owner(), unknownMember), HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void theMemberMustBeOfThisGym() {
        assertProblem(create(owner(), invoiceBody(sameera.id(), ISSUE, DUE, docLines())),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertThat(count()).isZero();
    }

    @Test
    void archivedOrErasedMembersGetNoNewInvoices() {
        assertProblem(create(owner(), invoiceBody(hiruni.id(), ISSUE, DUE, docLines())),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");

        members.setStatus(kasun.id(), MemberApiStatus.ERASED);
        assertProblem(create(owner(), invoiceBody(kasun.id(), ISSUE, DUE, docLines())),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ERASED");
        assertThat(count()).isZero();

        // Restored, the member can be invoiced again.
        members.setStatus(hiruni.id(), MemberApiStatus.ACTIVE);
        created(create(owner(), invoiceBody(hiruni.id(), ISSUE, DUE, docLines())));
    }

    @Test
    void anInactiveMemberCanBeInvoiced() {
        members.setStatus(kasun.id(), MemberApiStatus.INACTIVE);
        created(create(owner(), invoiceBody(kasun.id(), ISSUE, DUE, docLines())));
    }

    @Test
    void theArchivedRuleComesAfterTheOtherChecks() {
        assertProblem(create(owner(), invoiceBody(hiruni.id(), ISSUE, DUE, List.of())),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertProblem(create(owner().at(null), invoiceBody(hiruni.id(), ISSUE, DUE, docLines())),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
    }

    @Test
    void ownerReceptionAndFinanceMayCreateOthersMayNot() {
        Map<String, Object> body = invoiceBody(nimal.id(), ISSUE, DUE, docLines());

        created(create(atlas("RECEPTIONIST"), body));
        created(create(atlas("FINANCE"), body));
        assertProblem(create(atlas("TRAINER"), body), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(create(atlas("MEMBER"), body), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertThat(count()).isEqualTo(2);
    }

    private int count() {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM billing_invoice", Integer.class);
        return n == null ? 0 : n;
    }
}
