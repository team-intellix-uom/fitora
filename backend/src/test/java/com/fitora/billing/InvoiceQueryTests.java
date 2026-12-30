package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApiStatus;

/**
 * Reading invoices: {@code GET /invoices}, {@code GET /invoices/{id}},
 * {@code GET /members/{memberId}/invoices} and {@code GET /members/{memberId}/balance}.
 */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class InvoiceQueryTests extends BillingApiTestBase {

    private static final LocalDate OCT_1 = LocalDate.of(2026, 10, 1);
    private static final LocalDate OCT_15 = LocalDate.of(2026, 10, 15);
    private static final LocalDate NOV_1 = LocalDate.of(2026, 11, 1);
    private static final LocalDate DEC_20 = LocalDate.of(2026, 12, 20);
    private static final LocalDate JAN_10 = LocalDate.of(2027, 1, 10);

    private static String path(String id) {
        return INVOICES + "/" + id;
    }

    private static String memberPath(Object memberId, String rest) {
        return "/api/v1/members/" + memberId + rest;
    }

    private JsonNode list(String query) {
        return ok(get(owner(), INVOICES + query));
    }

    // ---- Detail ------------------------------------------------------------------------------

    @Test
    void anUnknownOrMalformedIdIsInvoiceNotFound() {
        assertProblem(get(owner(), path(UUID.randomUUID().toString())), HttpStatus.NOT_FOUND,
                "INVOICE_NOT_FOUND");
        assertProblem(get(owner(), path("not-a-uuid")), HttpStatus.NOT_FOUND,
                "INVOICE_NOT_FOUND");
    }

    @Test
    void showsOverdueOnceTheDueDateHasPassedAndSomethingIsOwed() {
        String id = createInvoice(owner(), nimal.id(), DEC_20, TODAY).path("id").asText();
        assertThat(ok(get(owner(), path(id))).path("overdue").asBoolean()).isFalse();

        clock.set(NOW.plusSeconds(24 * 3600));
        assertThat(ok(get(owner(), path(id))).path("overdue").asBoolean()).isTrue();

        markPaid(id, "3187.50");
        JsonNode paid = ok(get(owner(), path(id)));
        assertThat(paid.path("status").asText()).isEqualTo("PAID");
        assertThat(paid.path("balanceDue").decimalValue()).isEqualByComparingTo("0");
        assertThat(paid.path("overdue").asBoolean()).isFalse();
    }

    @Test
    void overdueUsesTheColomboBusinessDate() {
        String id = createInvoice(owner(), nimal.id(), DEC_20, TODAY).path("id").asText();
        // 2026-12-24 23:30 in Colombo is still the due date.
        clock.set(Instant.parse("2026-12-24T18:00:00Z"));
        assertThat(ok(get(owner(), path(id))).path("overdue").asBoolean()).isFalse();
        // 2026-12-25 00:30 in Colombo, although still 2026-12-24 in UTC.
        clock.set(Instant.parse("2026-12-24T19:00:00Z"));
        assertThat(ok(get(owner(), path(id))).path("overdue").asBoolean()).isTrue();
    }

    // ---- List --------------------------------------------------------------------------------

    @Test
    void listsNewestIssuedFirstWithSummaries() {
        createInvoice(owner(), nimal.id(), OCT_1, OCT_15);
        createInvoice(owner(), kasun.id(), DEC_20, JAN_10);
        createInvoice(owner().at(NUGEGODA), nimal.id(), NOV_1, NOV_1);

        JsonNode page = list("");

        assertThat(values(page.path("content"), "issueDate"))
                .containsExactly("2026-12-20", "2026-11-01", "2026-10-01");
        assertThat(page.path("totalElements").asInt()).isEqualTo(3);
        assertThat(page.path("size").asInt()).isEqualTo(20);
        JsonNode first = page.path("content").get(0);
        assertThat(first.path("member").path("fullName").asText()).isEqualTo("Kasun Silva");
        assertThat(first.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(first.path("total").decimalValue()).isEqualByComparingTo("3187.50");
        assertThat(first.has("items")).as("a summary has no lines").isFalse();
        JsonNode last = page.path("content").get(2);
        assertThat(last.path("overdue").asBoolean()).isTrue();
    }

    @Test
    void filtersByStatusSourceMemberDatesAndBranch() {
        String oct = createInvoice(owner(), nimal.id(), OCT_1, OCT_15).path("id").asText();
        String nov = createInvoice(owner().at(NUGEGODA), nimal.id(), NOV_1, NOV_1)
                .path("id").asText();
        String dec = createInvoice(owner(), kasun.id(), DEC_20, JAN_10).path("id").asText();
        markPaid(oct, "3187.50");
        markPaid(nov, "1000");

        assertThat(values(list("?status=PAID").path("content"), "id")).containsExactly(oct);
        assertThat(values(list("?status=PARTIALLY_PAID").path("content"), "id"))
                .containsExactly(nov);
        assertThat(values(list("?status=ISSUED").path("content"), "id")).containsExactly(dec);
        assertThat(values(list("?source=SERVICE").path("content"), "id")).hasSize(3);
        assertThat(list("?source=MEMBERSHIP").path("content")).isEmpty();
        assertThat(values(list("?memberId=" + kasun.id()).path("content"), "id"))
                .containsExactly(dec);
        assertThat(values(list("?from=2026-11-01&to=2026-12-20").path("content"), "id"))
                .containsExactly(dec, nov);
        assertThat(values(list("?from=2026-10-01&to=2026-10-01").path("content"), "id"))
                .containsExactly(oct);
        assertThat(list("?from=2026-12-21&to=2026-12-01").path("content")).isEmpty();
        assertThat(values(list("?branchId=" + NUGEGODA).path("content"), "id"))
                .containsExactly(nov);
    }

    @Test
    void searchesByInvoiceNumberOrMemberNameAndNumber() {
        String first = createInvoice(owner(), nimal.id(), OCT_1, OCT_15).path("id").asText();
        String second = createInvoice(owner(), kasun.id(), NOV_1, NOV_1).path("id").asText();

        assertThat(values(list("?search=inv-2026-000002").path("content"), "id"))
                .containsExactly(second);
        assertThat(values(list("?search=perera").path("content"), "id")).containsExactly(first);
        assertThat(values(list("?search=MEM-000003").path("content"), "id"))
                .containsExactly(second);
        assertThat(values(list("?search=%20%20").path("content"), "id")).hasSize(2);
        assertThat(list("?search=nobody").path("content")).isEmpty();
        // A LIKE wildcard is matched literally.
        assertThat(list("?search=%25").path("content")).isEmpty();
    }

    @Test
    void anArchivedMembersInvoicesAreNotFoundByTheirName() {
        // MemberApi's search leaves archived members out (backend notes in docs/api/billing.md).
        // Invoiced while active, archived afterwards.
        members.setStatus(hiruni.id(), MemberApiStatus.ACTIVE);
        String id = createInvoice(owner(), hiruni.id(), OCT_1, OCT_15).path("id").asText();
        members.setStatus(hiruni.id(), MemberApiStatus.ARCHIVED);

        assertThat(list("?search=hiruni").path("content")).isEmpty();
        assertThat(values(list("?search=INV-2026-000001").path("content"), "id"))
                .containsExactly(id);
    }

    @Test
    void pagesAndSortsByInvoiceFields() {
        createInvoice(owner(), nimal.id(), OCT_1, JAN_10, "300");
        createInvoice(owner(), nimal.id(), NOV_1, OCT_15.plusMonths(1), "100");
        createInvoice(owner(), nimal.id(), DEC_20, DEC_20, "200");

        JsonNode page = list("?page=1&size=2&sort=total,asc");
        assertThat(values(page.path("content"), "total")).containsExactly("300.0");
        assertThat(page.path("page").asInt()).isEqualTo(1);
        assertThat(page.path("size").asInt()).isEqualTo(2);
        assertThat(page.path("totalElements").asInt()).isEqualTo(3);
        assertThat(page.path("totalPages").asInt()).isEqualTo(2);

        assertThat(values(list("?sort=dueDate").path("content"), "dueDate"))
                .containsExactly("2026-11-15", "2026-12-20", "2027-01-10");
        assertThat(values(list("?sort=number,desc").path("content"), "number"))
                .containsExactly("INV-2026-000003", "INV-2026-000002", "INV-2026-000001");
    }

    @Test
    void rejectsInvalidParameters() {
        for (String query : List.of("?sort=member", "?sort=total,sideways", "?size=101",
                "?size=0", "?page=-1", "?status=OPEN", "?from=01-10-2026",
                "?memberId=not-a-uuid")) {
            assertProblem(get(owner(), INVOICES + query), HttpStatus.BAD_REQUEST,
                    "VALIDATION_FAILED");
        }
    }

    @Test
    void branchFilterOutsideTheGymIsBranchNotFound() {
        assertProblem(get(owner(), INVOICES + "?branchId=" + KANDY), HttpStatus.NOT_FOUND,
                "BRANCH_NOT_FOUND");
        assertProblem(get(owner(), INVOICES + "?branchId=" + UUID.randomUUID()),
                HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND");
    }

    @Test
    void looksEachMemberUpOncePerPage() {
        createInvoice(owner(), nimal.id(), OCT_1, OCT_15);
        createInvoice(owner(), nimal.id(), NOV_1, NOV_1);
        createInvoice(owner(), kasun.id(), DEC_20, JAN_10);
        members.clearLookups();

        list("");

        assertThat(members.lookups()).containsExactlyInAnyOrder(nimal.id(), kasun.id());
    }

    // ---- A member's invoices and balance -----------------------------------------------------

    @Test
    void listsMemberInvoicesOldestDueFirst() {
        String later = createInvoice(owner(), nimal.id(), DEC_20, JAN_10).path("id").asText();
        String paid = createInvoice(owner(), nimal.id(), OCT_1, OCT_15).path("id").asText();
        String earlier = createInvoice(owner(), nimal.id(), NOV_1, NOV_1).path("id").asText();
        createInvoice(owner(), kasun.id(), OCT_1, OCT_1);
        markPaid(paid, "3187.50");

        assertThat(values(ok(get(owner(), memberPath(nimal.id(), "/invoices"))).path("content"),
                "id")).containsExactly(paid, earlier, later);
        assertThat(values(ok(get(owner(), memberPath(nimal.id(), "/invoices?open=true")))
                .path("content"), "id")).containsExactly(earlier, later);
        JsonNode page = ok(get(owner(), memberPath(nimal.id(), "/invoices?size=1&page=1")));
        assertThat(values(page.path("content"), "id")).containsExactly(earlier);
        assertThat(page.path("totalPages").asInt()).isEqualTo(3);
    }

    @Test
    void sumsMemberBalance() {
        // Paid in full: not owed, even though its due date has passed.
        String paidLate = createInvoice(owner(), nimal.id(), OCT_1, OCT_15).path("id").asText();
        createInvoice(owner(), nimal.id(), DEC_20, JAN_10, "2587.50");
        String paid = createInvoice(owner(), nimal.id(), NOV_1, NOV_1, "500").path("id")
                .asText();
        markPaid(paidLate, "3187.50");
        markPaid(paid, "500");
        // 10000.00 still owed and overdue.
        String partly = createInvoice(owner(), nimal.id(), OCT_1, OCT_15, "15000").path("id")
                .asText();
        markPaid(partly, "5000");

        JsonNode balance = ok(get(owner(), memberPath(nimal.id(), "/balance")));

        assertThat(balance.path("memberId").asText()).isEqualTo(nimal.id().toString());
        assertThat(balance.path("outstanding").decimalValue()).isEqualByComparingTo("12587.50");
        assertThat(balance.path("overdueAmount").decimalValue()).isEqualByComparingTo("10000.00");
        assertThat(balance.path("openInvoiceCount").asInt()).isEqualTo(2);
        assertThat(balance.path("oldestDueDate").asText()).isEqualTo("2026-10-15");
    }

    @Test
    void memberWithoutInvoicesOwesNothing() {
        JsonNode balance = ok(get(owner(), memberPath(kasun.id(), "/balance")));

        assertThat(balance.path("outstanding").decimalValue()).isEqualByComparingTo("0");
        assertThat(balance.path("overdueAmount").decimalValue()).isEqualByComparingTo("0");
        assertThat(balance.path("openInvoiceCount").asInt()).isZero();
        assertThat(balance.path("oldestDueDate").isNull()).isTrue();
    }

    @Test
    void anUnknownOrMalformedMemberIsMemberNotFound() {
        for (String rest : List.of("/invoices", "/balance")) {
            assertProblem(get(owner(), memberPath(UUID.randomUUID(), rest)), HttpStatus.NOT_FOUND,
                    "MEMBER_NOT_FOUND");
            assertProblem(get(owner(), memberPath("not-a-uuid", rest)), HttpStatus.NOT_FOUND,
                    "MEMBER_NOT_FOUND");
        }
    }

    // ---- Roles -------------------------------------------------------------------------------

    @Test
    void ownerReceptionAndFinanceMayReadOthersMayNot() {
        String id = createInvoice(owner(), nimal.id(), OCT_1, OCT_15).path("id").asText();
        List<String> paths = List.of(INVOICES, path(id), memberPath(nimal.id(), "/invoices"),
                memberPath(nimal.id(), "/balance"));

        for (String path : paths) {
            ok(get(atlas("RECEPTIONIST"), path));
            ok(get(atlas("FINANCE"), path));
            assertProblem(get(atlas("TRAINER"), path), HttpStatus.FORBIDDEN, "FORBIDDEN");
            assertProblem(get(atlas("MEMBER"), path), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
    }
}
