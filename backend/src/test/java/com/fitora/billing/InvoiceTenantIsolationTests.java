package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;

/** One gym never sees or touches another gym's invoices (docs/api/billing.md: always 404). */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class InvoiceTenantIsolationTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    private String atlasInvoice;
    private String pulseInvoice;

    @BeforeEach
    void invoices() {
        atlasInvoice = createInvoice(owner(), nimal.id(), ISSUE, DUE).path("id").asText();
        pulseInvoice = createInvoice(pulse("OWNER"), sameera.id(), ISSUE, DUE).path("id")
                .asText();
    }

    @Test
    void anotherGymsInvoiceIsNotFound() {
        for (String role : new String[] {"OWNER", "RECEPTIONIST", "FINANCE"}) {
            assertProblem(get(pulse(role), INVOICES + "/" + atlasInvoice), HttpStatus.NOT_FOUND,
                    "INVOICE_NOT_FOUND");
        }
        ok(get(pulse("OWNER"), INVOICES + "/" + pulseInvoice));
    }

    @Test
    void listsShowOnlyTheGymsOwnInvoices() {
        JsonNode pulseList = ok(get(pulse("OWNER"), INVOICES));
        assertThat(values(pulseList.path("content"), "id")).containsExactly(pulseInvoice);

        // Searching for the other gym's number, member or member number finds nothing extra.
        for (String search : new String[] {"INV-2026-000001", "nimal", "MEM-000012"}) {
            JsonNode found = ok(get(pulse("OWNER"), INVOICES + "?search=" + search));
            assertThat(values(found.path("content"), "id")).doesNotContain(atlasInvoice);
        }
        JsonNode byMember = ok(get(pulse("OWNER"), INVOICES + "?memberId=" + nimal.id()));
        assertThat(byMember.path("content")).isEmpty();
    }

    @Test
    void anotherGymsBranchIsNotFilter() {
        assertProblem(get(pulse("OWNER"), INVOICES + "?branchId=" + COLOMBO),
                HttpStatus.NOT_FOUND, "BRANCH_NOT_FOUND");
    }

    @Test
    void anotherGymsMemberIsNotFound() {
        assertProblem(get(pulse("OWNER"), "/api/v1/members/" + nimal.id() + "/invoices"),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(get(pulse("OWNER"), "/api/v1/members/" + nimal.id() + "/balance"),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertProblem(post(pulse("OWNER"), INVOICES, invoiceBody(nimal.id(), ISSUE, DUE,
                docLines())), HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void anotherGymsBranchCantIssueInvoices() {
        assertProblem(post(pulse("OWNER").at(COLOMBO), INVOICES, invoiceBody(sameera.id(), ISSUE,
                DUE, docLines())), HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
    }

    @Test
    void eachGymsRowsCarryItsOwnTenant() {
        assertThat(jdbc.queryForObject("SELECT tenant_id FROM billing_invoice WHERE id = ?::uuid",
                java.util.UUID.class, atlasInvoice)).isEqualTo(ATLAS);
        assertThat(jdbc.queryForList("SELECT DISTINCT tenant_id FROM billing_invoice_item"
                + " WHERE invoice_id = ?::uuid", java.util.UUID.class, pulseInvoice))
                .containsExactly(PULSE);
    }
}
