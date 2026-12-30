package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * {@code GET /invoices} for a receptionist covers only their assigned branches; a member's
 * invoices and balance still cover every branch. The callers are signed in with real access
 * tokens, so auth's filter checks {@code X-Branch-Id} as in production.
 */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class InvoiceBranchScopeTests extends BillingApiTestBase {

    private static final LocalDate ISSUE = LocalDate.of(2026, 10, 1);
    private static final LocalDate DUE = LocalDate.of(2026, 10, 15);

    private String colomboInvoice;
    private String nugegodaInvoice;

    @BeforeEach
    void invoices() {
        colomboInvoice = createInvoice(owner(), nimal.id(), ISSUE, DUE).path("id").asText();
        nugegodaInvoice = createInvoice(owner().at(NUGEGODA), nimal.id(), ISSUE, DUE)
                .path("id").asText();
    }

    private JsonNode list(As as, String query) {
        return ok(get(as, INVOICES + query));
    }

    @Test
    void receptionistListsOnlyTheirBranches() {
        As colombo = signedIn("RECEPTIONIST", COLOMBO);

        assertThat(values(list(colombo, "").path("content"), "id"))
                .containsExactly(colomboInvoice);
        assertThat(values(list(colombo, "?search=nimal").path("content"), "id"))
                .containsExactly(colomboInvoice);
        assertThat(values(list(colombo, "?memberId=" + nimal.id()).path("content"), "id"))
                .containsExactly(colomboInvoice);
        assertThat(values(list(colombo, "?branchId=" + COLOMBO).path("content"), "id"))
                .containsExactly(colomboInvoice);
        assertThat(list(colombo, "").path("totalElements").asInt()).isEqualTo(1);
    }

    @Test
    void anUnassignedBranchFilterIsForbidden() {
        As colombo = signedIn("RECEPTIONIST", COLOMBO);

        assertProblem(get(colombo, INVOICES + "?branchId=" + NUGEGODA), HttpStatus.FORBIDDEN,
                "FORBIDDEN");
        // Another gym's branch is still unknown here.
        assertProblem(get(colombo, INVOICES + "?branchId=" + KANDY), HttpStatus.NOT_FOUND,
                "BRANCH_NOT_FOUND");
    }

    @Test
    void receptionistOfBothBranchesSeesBoth() {
        As both = signedIn("RECEPTIONIST", COLOMBO, NUGEGODA);

        assertThat(values(list(both, "").path("content"), "id"))
                .containsExactlyInAnyOrder(colomboInvoice, nugegodaInvoice);
        assertThat(values(list(both, "?branchId=" + NUGEGODA).path("content"), "id"))
                .containsExactly(nugegodaInvoice);
    }

    @Test
    void receptionistWithoutBranchesSeesNothing() {
        assertThat(list(signedIn("RECEPTIONIST"), "").path("content")).isEmpty();
    }

    @Test
    void memberInvoicesAndBalanceStillCoverEveryBranch() {
        As colombo = signedIn("RECEPTIONIST", COLOMBO);
        String member = "/api/v1/members/" + nimal.id();

        assertThat(values(ok(get(colombo, member + "/invoices")).path("content"), "id"))
                .containsExactlyInAnyOrder(colomboInvoice, nugegodaInvoice);
        assertThat(ok(get(colombo, member + "/balance")).path("openInvoiceCount").asInt())
                .isEqualTo(2);
        // The member views link to every invoice they list.
        ok(get(colombo, INVOICES + "/" + nugegodaInvoice));
    }

    @Test
    void ownersAndFinanceSeeEveryBranch() {
        assertThat(values(list(signedIn("OWNER"), "").path("content"), "id"))
                .containsExactlyInAnyOrder(colomboInvoice, nugegodaInvoice);
        assertThat(values(list(signedIn("FINANCE", COLOMBO), "").path("content"), "id"))
                .containsExactlyInAnyOrder(colomboInvoice, nugegodaInvoice);
    }

    @Test
    void authRejectsBranchHeaderTheCallerCantActIn() {
        // Known difference #1 in docs/api/billing.md: auth answers 403 before billing runs.
        As colombo = signedIn("RECEPTIONIST", COLOMBO);
        assertProblem(post(colombo.at(NUGEGODA), INVOICES, invoiceBody(nimal.id(), ISSUE, DUE,
                docLines())), HttpStatus.FORBIDDEN, "FORBIDDEN");
        created(post(colombo, INVOICES, invoiceBody(nimal.id(), ISSUE, DUE, docLines())));
    }
}
