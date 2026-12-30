package com.fitora.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import com.fitora.billing.api.BillingApi;
import com.fitora.billing.api.CreatedInvoice;
import com.fitora.billing.api.DiscountType;
import com.fitora.billing.api.InvoiceInfo;
import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.api.MemberBalance;
import com.fitora.billing.api.NewInvoice;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.common.api.ApiException;
import com.fitora.common.api.Money;
import com.fitora.common.api.TenantContext;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;
import com.fitora.member.api.MemberApiStatus;

/**
 * {@link BillingApi} as other modules call it, e.g. memberships selling a plan
 * (docs/api/memberships.md: one line "Membership - {plan}", PERCENT discount, issued today, due on
 * the start date, in the sale's transaction).
 */
@EnabledIf("com.fitora.billing.BillingApiTestBase#databaseAvailable")
class BillingApiTests extends BillingApiTestBase {

    private static final LocalDate START = LocalDate.of(2027, 1, 1);

    @Autowired
    BillingApi billing;

    @Autowired
    TransactionTemplate tx;

    private <T> T inAtlas(Supplier<T> work) {
        try (TenantContext.Scope ignored = TenantContext.enter(ATLAS)) {
            return tx.execute(status -> work.get());
        }
    }

    private NewInvoice membershipSale(UUID memberId, UUID branchId, UUID membershipId) {
        return new NewInvoice(memberId, branchId, InvoiceSource.MEMBERSHIP, membershipId, TODAY,
                START, null, List.of(new NewInvoiceLine("Membership - Monthly Standard", 1,
                        Money.of("15000"), DiscountType.PERCENT, new BigDecimal("10"),
                        new BigDecimal("15"))));
    }

    @Test
    void createsMembershipInvoiceAsTheSellerAsks() {
        UUID membershipId = UUID.randomUUID();

        CreatedInvoice created = inAtlas(() -> billing.createInvoice(
                membershipSale(nimal.id(), COLOMBO, membershipId)));

        // 15000 − 10% = 13500, + 15% tax = 15525.
        assertThat(created.number()).isEqualTo("INV-2026-000001");
        assertThat(created.total()).isEqualTo(Money.of("15525"));
        assertThat(jdbc.queryForMap("SELECT source, source_id, issue_date, due_date, created_by"
                + " FROM billing_invoice WHERE id = ?", created.id()))
                .containsEntry("source", "MEMBERSHIP")
                .containsEntry("source_id", membershipId)
                .containsEntry("issue_date", java.sql.Date.valueOf(TODAY))
                .containsEntry("due_date", java.sql.Date.valueOf(START))
                .containsEntry("created_by", null);
        // Shown like any other invoice.
        assertThat(ok(get(owner(), INVOICES + "/" + created.id())).path("source").asText())
                .isEqualTo("MEMBERSHIP");
    }

    @Test
    void runsInTheCallersTransaction() {
        try (TenantContext.Scope ignored = TenantContext.enter(ATLAS)) {
            tx.executeWithoutResult(status -> {
                billing.createInvoice(membershipSale(nimal.id(), COLOMBO, UUID.randomUUID()));
                // The sale fails afterwards.
                status.setRollbackOnly();
            });
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM billing_invoice", Integer.class))
                .isZero();

        // Its number was given back.
        CreatedInvoice next = inAtlas(() -> billing.createInvoice(
                membershipSale(nimal.id(), COLOMBO, UUID.randomUUID())));
        assertThat(next.number()).isEqualTo("INV-2026-000001");
    }

    @Test
    void reportsEveryFieldProblemWithTheDocsPaths() {
        NewInvoice invalid = new NewInvoice(nimal.id(), COLOMBO, null, null, TODAY,
                TODAY.minusDays(1), null, List.of(new NewInvoiceLine(" ", 0, Money.of("100"),
                        DiscountType.PERCENT, new BigDecimal("120"), new BigDecimal("15"))));

        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(invalid)))
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getCode()).isEqualTo("VALIDATION_FAILED");
                    assertThat(fieldCodes(ex)).containsExactlyInAnyOrder("source:REQUIRED",
                            "dueDate:OUT_OF_RANGE", "lines[0].description:REQUIRED",
                            "lines[0].quantity:OUT_OF_RANGE",
                            "lines[0].discountValue:OUT_OF_RANGE");
                });
    }

    @Test
    void checksTheBranchAndTheMember() {
        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(
                membershipSale(nimal.id(), null, null))))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("BRANCH_REQUIRED"));
        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(
                membershipSale(nimal.id(), KANDY, null))))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("BRANCH_REQUIRED"));
        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(
                membershipSale(sameera.id(), COLOMBO, null))))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("MEMBER_NOT_FOUND"));
    }

    @Test
    void refusesToInvoiceArchivedOrErasedMembers() {
        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(
                membershipSale(hiruni.id(), COLOMBO, null))))
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.getStatus().value()).isEqualTo(422);
                    assertThat(ex.getCode()).isEqualTo("MEMBER_ARCHIVED");
                });
        members.setStatus(kasun.id(), MemberApiStatus.ERASED);
        assertThatThrownBy(() -> inAtlas(() -> billing.createInvoice(
                membershipSale(kasun.id(), COLOMBO, null))))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("MEMBER_ERASED"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM billing_invoice", Integer.class))
                .isZero();
    }

    @Test
    void findsAnInvoicesBalanceDueInItsOwnGymOnly() {
        CreatedInvoice created = inAtlas(() -> billing.createInvoice(
                membershipSale(nimal.id(), COLOMBO, UUID.randomUUID())));
        markPaid(created.id().toString(), "5525");

        InvoiceInfo info = inAtlas(() -> billing.findInvoice(created.id())).orElseThrow();
        assertThat(info.number()).isEqualTo(created.number());
        assertThat(info.status()).isEqualTo(InvoiceStatus.PARTIALLY_PAID);
        assertThat(info.total()).isEqualTo(Money.of("15525"));
        assertThat(info.amountPaid()).isEqualTo(Money.of("5525"));
        assertThat(info.balanceDue()).isEqualTo(Money.of("10000"));

        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertThat(billing.findInvoice(created.id())).isEmpty();
        }
        assertThat(inAtlas(() -> billing.findInvoice(UUID.randomUUID()))).isEmpty();
        assertThat(inAtlas(() -> billing.findInvoice(null))).isEmpty();
    }

    @Test
    void givesMemberBalance() {
        inAtlas(() -> billing.createInvoice(membershipSale(nimal.id(), COLOMBO, null)));

        MemberBalance balance = inAtlas(() -> billing.balance(nimal.id()));
        assertThat(balance.outstanding()).isEqualTo(Money.of("15525"));
        assertThat(balance.overdueAmount()).isEqualTo(Money.ZERO);
        assertThat(balance.openInvoiceCount()).isEqualTo(1);
        assertThat(balance.oldestDueDate()).isEqualTo(START);

        assertThatThrownBy(() -> inAtlas(() -> billing.balance(sameera.id())))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.getCode()).isEqualTo("MEMBER_NOT_FOUND"));
    }

    @SuppressWarnings("unchecked")
    private static List<String> fieldCodes(ApiException ex) {
        Map<String, Object> extensions = ex.getExtensions();
        return ((List<FieldErrorItem>) extensions.get("fieldErrors")).stream()
                .map(e -> e.field() + ":" + e.code())
                .toList();
    }
}
