package com.fitora.billing.service;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.billing.api.InvoiceStatus;
import com.fitora.billing.domain.Invoice;
import com.fitora.billing.domain.Payment;
import com.fitora.billing.repository.IdempotencyKeyStore;
import com.fitora.billing.repository.IdempotencyKeyStore.StoredKey;
import com.fitora.billing.repository.InvoiceRepository;
import com.fitora.billing.repository.PaymentRepository;
import com.fitora.billing.repository.PaymentSpecifications;
import com.fitora.billing.web.dto.PaymentResponse;
import com.fitora.billing.web.dto.RecordPaymentRequest;
import com.fitora.common.api.PageResponse;
import com.fitora.common.api.SequenceService;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.MemberApi;

/**
 * Payments (docs/api/billing.md#payments): record one against a member's invoices, list them, and
 * show a receipt. Scoped to the current tenant like everything in billing.
 *
 * <p>Recording runs in one transaction, and anything it refuses rolls back entirely, including the
 * claim on the {@code Idempotency-Key}. Concurrent payments wait for each other: the key (only for
 * the same key), then the invoices in id order ({@code SELECT ... FOR UPDATE}), then the receipt
 * counter, always in that order, so they can't deadlock.
 */
@Service
@Transactional
public class PaymentService {

    /** The prefix of {@code RCPT-2026-000001} ({@code SequenceService}). */
    static final String NUMBER_PREFIX = "RCPT";

    /** A recorded payment, and whether it was recorded by an earlier request with the same key. */
    public record Recorded(PaymentResponse payment, boolean replayed) {
    }

    private final PaymentRepository payments;
    private final InvoiceRepository invoices;
    private final IdempotencyKeyStore keys;
    private final SequenceService sequences;
    private final MemberApi members;
    private final BranchGuard branchGuard;
    private final BillingLookups lookups;
    private final BillingCaller caller;
    private final PaymentViews views;
    private final Clock clock;
    private final ZoneId zone;

    public PaymentService(PaymentRepository payments, InvoiceRepository invoices,
            IdempotencyKeyStore keys, SequenceService sequences, MemberApi members,
            BranchGuard branchGuard, BillingLookups lookups, BillingCaller caller,
            PaymentViews views, Clock clock, ZoneId defaultBusinessZone) {
        this.payments = payments;
        this.invoices = invoices;
        this.keys = keys;
        this.sequences = sequences;
        this.members = members;
        this.branchGuard = branchGuard;
        this.lookups = lookups;
        this.caller = caller;
        this.views = views;
        this.clock = clock;
        this.zone = defaultBusinessZone;
    }

    /**
     * {@code POST /payments}. Checks, in order: the key ({@code 400}); an earlier use of the key
     * (replay, or {@code 409}); the fields ({@code 400}); the branch ({@code 400}); that the
     * allocations add up ({@code 422}); the member ({@code 404}; archived members may pay); then,
     * with the invoices locked, each allocation ({@code 404}, then {@code 422}s).
     */
    public Recorded record(String keyHeader, String branchHeader, RecordPaymentRequest request) {
        UUID tenantId = TenantContext.requireTenantId();
        UUID key = InvoiceService.parse(keyHeader)
                .orElseThrow(BillingErrors::idempotencyKeyRequired);
        String fingerprint = PaymentRules.fingerprint(request);
        Instant now = Instant.now(clock);

        Optional<Recorded> earlier = earlier(tenantId, key, fingerprint, now);
        if (earlier.isPresent()) {
            return earlier.get();
        }

        PaymentRules.Checked payment = PaymentRules.check(request);
        UUID branchId = branchGuard.requireCurrent(branchHeader);
        if (payment.allocated().compareTo(payment.amount()) != 0) {
            throw BillingErrors.allocationMismatch(payment.amount(), payment.allocated());
        }
        if (members.getSummary(payment.memberId()).isEmpty()) {
            throw BillingErrors.memberNotFound();
        }

        UUID paymentId = UUID.randomUUID();
        if (!keys.claim(tenantId, key, fingerprint, paymentId, now)) {
            // Another request with this key committed while this one waited for it.
            return earlier(tenantId, key, fingerprint, now).orElseThrow(() ->
                    new IllegalStateException("Idempotency key " + key + " is taken but gone"));
        }

        Map<UUID, Invoice> locked = invoices.findForUpdate(tenantId,
                payment.allocations().stream().map(PaymentRules.Allocation::invoiceId).toList())
                .stream().collect(Collectors.toMap(Invoice::getId, Function.identity()));
        for (PaymentRules.Allocation allocation : payment.allocations()) {
            Invoice invoice = locked.get(allocation.invoiceId());
            if (invoice == null) {
                throw BillingErrors.invoiceNotFound();
            }
            if (!invoice.getMemberId().equals(payment.memberId())) {
                throw BillingErrors.invoiceMemberMismatch(invoice.getId());
            }
            if (invoice.getStatus() == InvoiceStatus.PAID) {
                throw BillingErrors.invoiceAlreadyPaid(invoice.getId());
            }
            if (allocation.amount().compareTo(invoice.balanceDue()) > 0) {
                throw BillingErrors.paymentExceedsBalance(invoice.getId(), invoice.balanceDue());
            }
        }

        Payment recorded = new Payment(paymentId, sequences.next(NUMBER_PREFIX), branchId,
                payment.memberId(), payment.method(), payment.reference(), payment.amount(),
                caller.userIdOrNull(), now);
        for (PaymentRules.Allocation allocation : payment.allocations()) {
            recorded.allocate(allocation.invoiceId(), allocation.amount());
            locked.get(allocation.invoiceId()).applyPayment(allocation.amount());
        }
        Payment saved = payments.save(recorded);
        // TODO(F6): AuditService.record(PAYMENT_RECORDED, {paymentId, number, memberId, amount}).
        return new Recorded(views.detail(saved), false);
    }

    /** {@code GET /payments}. */
    @Transactional(readOnly = true)
    public PageResponse<PaymentResponse> list(PaymentQuery query, Pageable pageable) {
        UUID branchId = branchGuard.requireFilter(query.branchId());
        String search = query.search() == null || query.search().isBlank() ? null
                : query.search().strip();
        PaymentSpecifications.Criteria criteria = new PaymentSpecifications.Criteria(
                TenantContext.requireTenantId(), branchId, query.memberId(), query.method(),
                query.from() == null ? null : query.from().atStartOfDay(zone).toInstant(),
                query.to() == null ? null : query.to().plusDays(1).atStartOfDay(zone).toInstant(),
                search, lookups.memberIdsMatching(search));
        return views.page(payments.findAll(PaymentSpecifications.matching(criteria), pageable));
    }

    /** {@code GET /payments/{id}}; a malformed id is {@code 404 PAYMENT_NOT_FOUND} too. */
    @Transactional(readOnly = true)
    public PaymentResponse detail(String id) {
        UUID tenantId = TenantContext.requireTenantId();
        return InvoiceService.parse(id)
                .flatMap(paymentId -> payments.findByIdAndTenantId(paymentId, tenantId))
                .map(views::detail)
                .orElseThrow(BillingErrors::paymentNotFound);
    }

    /**
     * The payment an earlier request with {@code key} recorded, if its claim is less than a day
     * old: replayed for the same request, {@code 409} for a different one.
     */
    private Optional<Recorded> earlier(UUID tenantId, UUID key, String fingerprint,
            Instant now) {
        Optional<StoredKey> stored = keys.find(tenantId, key)
                .filter(k -> !k.createdAt().isBefore(now.minus(IdempotencyKeyStore.RETENTION)));
        if (stored.isEmpty()) {
            return Optional.empty();
        }
        if (!stored.get().requestHash().equals(fingerprint)) {
            throw BillingErrors.idempotencyKeyConflict();
        }
        Payment payment = payments.findByIdAndTenantId(stored.get().paymentId(), tenantId)
                .orElseThrow(() -> new IllegalStateException(
                        "Payment of idempotency key " + key + " is missing"));
        return Optional.of(new Recorded(views.detail(payment), true));
    }
}
