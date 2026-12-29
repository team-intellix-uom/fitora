package com.fitora.billing.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.auth.api.CurrentUser;
import com.fitora.billing.api.BillingApi;
import com.fitora.billing.api.CreatedInvoice;
import com.fitora.billing.api.InvoiceInfo;
import com.fitora.billing.api.InvoiceSource;
import com.fitora.billing.api.MemberBalance;
import com.fitora.billing.api.NewInvoice;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.billing.domain.Invoice;
import com.fitora.billing.repository.BalanceRow;
import com.fitora.billing.repository.InvoiceRepository;
import com.fitora.billing.repository.InvoiceSpecifications;
import com.fitora.billing.repository.InvoiceSpecifications.Criteria;
import com.fitora.billing.repository.PaymentRepository;
import com.fitora.billing.web.dto.CreateInvoiceRequest;
import com.fitora.billing.web.dto.InvoiceResponse;
import com.fitora.billing.web.dto.InvoiceSummaryResponse;
import com.fitora.common.api.Money;
import com.fitora.common.api.PageResponse;
import com.fitora.common.api.SequenceService;
import com.fitora.common.api.TenantContext;
import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberPickerItem;

/**
 * Invoices (docs/api/billing.md#invoices) and the {@link BillingApi} other modules call. Every
 * read and write is scoped to the current tenant: another tenant's invoice or member is a
 * {@code 404}, never shown.
 */
@Service
@Transactional
public class InvoiceService implements BillingApi {

    /** The prefix of {@code INV-2026-000001} ({@code SequenceService}). */
    static final String NUMBER_PREFIX = "INV";

    /** A shorter search matches only invoice numbers, as the member search needs 2 characters. */
    private static final int MIN_MEMBER_SEARCH = 2;

    private final InvoiceRepository invoices;
    private final PaymentRepository payments;
    private final SequenceService sequences;
    private final MemberApi members;
    private final BranchGuard branchGuard;
    private final InvoiceViews views;
    private final CurrentUser currentUser;
    private final Clock clock;

    public InvoiceService(InvoiceRepository invoices, PaymentRepository payments,
            SequenceService sequences, MemberApi members, BranchGuard branchGuard,
            InvoiceViews views, CurrentUser currentUser, Clock clock) {
        this.invoices = invoices;
        this.payments = payments;
        this.sequences = sequences;
        this.members = members;
        this.branchGuard = branchGuard;
        this.views = views;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    // ---- HTTP --------------------------------------------------------------------------------

    /**
     * {@code POST /invoices}: a {@code SERVICE} invoice at the {@code X-Branch-Id} branch. Checks
     * the fields ({@code 400 VALIDATION_FAILED}), then the branch ({@code 400 BRANCH_REQUIRED}),
     * then the member ({@code 404 MEMBER_NOT_FOUND}).
     */
    public InvoiceResponse createServiceInvoice(String branchHeader, CreateInvoiceRequest request) {
        InvoiceRules.Draft draft = request.toDraft();
        List<NewInvoiceLine> lines = InvoiceRules.check(draft);
        UUID branchId = branchGuard.requireCurrent(branchHeader);
        requireMember(draft.memberId());
        Invoice invoice = issue(branchId, InvoiceSource.SERVICE, null, draft, lines);
        return views.detail(invoice, List.of());
    }

    /** {@code GET /invoices}. */
    @Transactional(readOnly = true)
    public PageResponse<InvoiceSummaryResponse> list(InvoiceQuery query, Pageable pageable) {
        UUID tenantId = TenantContext.requireTenantId();
        UUID branchId = branchGuard.requireFilter(query.branchId());
        String search = query.search() == null || query.search().isBlank() ? null
                : query.search().strip();
        Criteria criteria = new Criteria(tenantId, branchId, query.memberId(), query.status(),
                query.source(), query.from(), query.to(), search, searchMembers(search), false);
        return views.page(invoices.findAll(InvoiceSpecifications.matching(criteria), pageable));
    }

    /** {@code GET /invoices/{id}}; a malformed id is {@code 404 INVOICE_NOT_FOUND} too. */
    @Transactional(readOnly = true)
    public InvoiceResponse detail(String id) {
        UUID tenantId = TenantContext.requireTenantId();
        Invoice invoice = parse(id)
                .flatMap(invoiceId -> invoices.findByIdAndTenantId(invoiceId, tenantId))
                .orElseThrow(BillingErrors::invoiceNotFound);
        return views.detail(invoice, payments.findByInvoice(tenantId, invoice.getId()));
    }

    /** {@code GET /members/{memberId}/invoices}; {@code open}: only unpaid ones. */
    @Transactional(readOnly = true)
    public PageResponse<InvoiceSummaryResponse> memberInvoices(String memberId, boolean open,
            Pageable pageable) {
        UUID member = requireMember(parse(memberId).orElse(null));
        Criteria criteria = Criteria.ofMember(TenantContext.requireTenantId(), member, open);
        return views.page(invoices.findAll(InvoiceSpecifications.matching(criteria), pageable));
    }

    /** {@code GET /members/{memberId}/balance}. */
    @Transactional(readOnly = true)
    public MemberBalance memberBalance(String memberId) {
        return balance(parse(memberId).orElse(null));
    }

    // ---- BillingApi --------------------------------------------------------------------------

    @Override
    public CreatedInvoice createInvoice(NewInvoice invoice) {
        InvoiceRules.Draft draft = new InvoiceRules.Draft(invoice.memberId(), invoice.issueDate(),
                invoice.dueDate(), invoice.notes(), invoice.lines() == null ? null
                        : invoice.lines().stream().map(l -> l == null ? null
                                : InvoiceRules.DraftLine.of(l)).toList());
        List<FieldErrorItem> sourceError = invoice.source() != null ? List.of()
                : List.of(new FieldErrorItem("source", "Choose the source.",
                        GlobalExceptionHandler.REQUIRED));
        List<NewInvoiceLine> lines = InvoiceRules.check(draft, sourceError);
        UUID branchId = branchGuard.requireBranch(invoice.branchId());
        requireMember(draft.memberId());
        Invoice saved = issue(branchId, invoice.source(), invoice.sourceId(), draft, lines);
        return new CreatedInvoice(saved.getId(), saved.getNumber(), saved.getTotal());
    }

    @Override
    @Transactional(readOnly = true)
    public MemberBalance balance(UUID memberId) {
        UUID member = requireMember(memberId);
        BalanceRow row = invoices.balance(TenantContext.requireTenantId(), member, views.today());
        return new MemberBalance(member, Money.of(row.outstanding()),
                Money.of(row.overdueAmount()), Math.toIntExact(row.openInvoiceCount()),
                row.oldestDueDate());
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<InvoiceInfo> findInvoice(UUID invoiceId) {
        if (invoiceId == null) {
            return Optional.empty();
        }
        return invoices.findByIdAndTenantId(invoiceId, TenantContext.requireTenantId())
                .map(i -> new InvoiceInfo(i.getId(), i.getNumber(), i.getStatus(), i.getTotal(),
                        i.getAmountPaid(), i.balanceDue()));
    }

    // ---- Helpers -----------------------------------------------------------------------------

    /** Numbers and saves a checked invoice, in the caller's transaction. */
    private Invoice issue(UUID branchId, InvoiceSource source, UUID sourceId,
            InvoiceRules.Draft draft, List<NewInvoiceLine> lines) {
        Invoice invoice = new Invoice(UUID.randomUUID(), sequences.next(NUMBER_PREFIX), branchId,
                draft.memberId(), source, sourceId, draft.issueDate(), draft.dueDate(),
                notes(draft), lines, signedInUser(), Instant.now(clock));
        Invoice saved = invoices.save(invoice);
        // TODO(F6): AuditService.record(INVOICE_CREATED, {invoiceId, number, memberId, total}).
        return saved;
    }

    private static String notes(InvoiceRules.Draft draft) {
        return draft.notes() == null || draft.notes().isBlank() ? null : draft.notes().strip();
    }

    /** The staff user of the request; {@code null} outside one (e.g. a scheduled job). */
    private UUID signedInUser() {
        try {
            return currentUser.id();
        } catch (AuthenticationException notSignedIn) {
            return null;
        }
    }

    /** The member's id when they exist in this tenant (any status). */
    private UUID requireMember(UUID memberId) {
        if (memberId == null || members.getSummary(memberId).isEmpty()) {
            throw BillingErrors.memberNotFound();
        }
        return memberId;
    }

    /** Members whose name or number matches; the member module needs 2 characters. */
    private Set<UUID> searchMembers(String search) {
        if (search == null || search.length() < MIN_MEMBER_SEARCH) {
            return Set.of();
        }
        return members.searchForPicker(search, MemberApi.MAX_PICKER_LIMIT).stream()
                .map(MemberPickerItem::id).collect(Collectors.toSet());
    }

    private static Optional<UUID> parse(String id) {
        if (id == null) {
            return Optional.empty();
        }
        try {
            return Optional.of(UUID.fromString(id.strip()));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
