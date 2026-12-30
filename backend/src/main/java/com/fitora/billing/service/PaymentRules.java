package com.fitora.billing.service;

import static com.fitora.common.web.GlobalExceptionHandler.INVALID;
import static com.fitora.common.web.GlobalExceptionHandler.INVALID_FORMAT;
import static com.fitora.common.web.GlobalExceptionHandler.OUT_OF_RANGE;
import static com.fitora.common.web.GlobalExceptionHandler.REQUIRED;
import static com.fitora.common.web.GlobalExceptionHandler.TOO_LONG;
import static com.fitora.common.web.GlobalExceptionHandler.TOO_SHORT;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.fitora.billing.api.PaymentMethod;
import com.fitora.billing.web.dto.RecordPaymentRequest;
import com.fitora.common.api.Money;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;

/**
 * The field rules of {@code POST /payments} (docs/api/billing.md#post-payments), every problem
 * reported at once, and the fingerprint that tells a retry from a different request with the same
 * {@code Idempotency-Key}.
 */
public final class PaymentRules {

    public static final int MAX_ALLOCATIONS = 50;
    public static final int MAX_REFERENCE = 100;

    private static final int MONEY_DECIMALS = 2;

    /** A valid payment. {@code reference} is trimmed, and {@code null} when blank. */
    public record Checked(UUID memberId, PaymentMethod method, Money amount, String reference,
            List<Allocation> allocations) {

        /** The sum of the allocations. */
        public Money allocated() {
            return allocations.stream().map(Allocation::amount).reduce(Money.ZERO, Money::add);
        }
    }

    /** One valid allocation. */
    public record Allocation(UUID invoiceId, Money amount) {
    }

    private PaymentRules() {
    }

    /**
     * The payment, once every field is valid.
     *
     * @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED} with every problem
     */
    public static Checked check(RecordPaymentRequest request) {
        List<FieldErrorItem> errors = new ArrayList<>();
        if (request.memberId() == null) {
            errors.add(error("memberId", REQUIRED, "Choose a member."));
        }
        if (request.method() == null) {
            errors.add(error("method", REQUIRED, "Choose how it was paid."));
        }
        amount("amount", request.amount(), errors);

        String reference = request.reference() == null || request.reference().isBlank() ? null
                : request.reference().strip();
        if (reference == null && request.method() != null
                && request.method() != PaymentMethod.CASH) {
            errors.add(error("reference", REQUIRED,
                    "Enter the card, transfer or online reference."));
        } else if (reference != null && reference.length() > MAX_REFERENCE) {
            errors.add(error("reference", TOO_LONG,
                    "Use at most " + MAX_REFERENCE + " characters."));
        }

        List<RecordPaymentRequest.Allocation> requested = request.allocations();
        List<Allocation> allocations = new ArrayList<>();
        if (requested == null) {
            errors.add(error("allocations", REQUIRED, "Choose the invoices this pays."));
        } else if (requested.isEmpty()) {
            errors.add(error("allocations", TOO_SHORT, "Choose the invoices this pays."));
        } else if (requested.size() > MAX_ALLOCATIONS) {
            errors.add(error("allocations", TOO_LONG,
                    "Pay at most " + MAX_ALLOCATIONS + " invoices at once."));
        } else {
            Set<UUID> seen = new HashSet<>();
            for (int i = 0; i < requested.size(); i++) {
                String path = "allocations[" + i + "]";
                RecordPaymentRequest.Allocation a = requested.get(i);
                if (a == null) {
                    errors.add(error(path, REQUIRED, "This allocation is empty."));
                    continue;
                }
                int before = errors.size();
                if (a.invoiceId() == null) {
                    errors.add(error(path + ".invoiceId", REQUIRED, "Choose an invoice."));
                } else if (!seen.add(a.invoiceId())) {
                    errors.add(error(path + ".invoiceId", INVALID,
                            "This invoice is already in the list."));
                }
                amount(path + ".amount", a.amount(), errors);
                if (errors.size() == before) {
                    allocations.add(new Allocation(a.invoiceId(), Money.of(a.amount())));
                }
            }
        }

        if (!errors.isEmpty()) {
            throw BillingErrors.validation(errors);
        }
        return new Checked(request.memberId(), request.method(), Money.of(request.amount()),
                reference, List.copyOf(allocations));
    }

    /**
     * SHA-256 (hex) of the request's meaning: the same payment sent again matches even when its
     * numbers are written differently ({@code 7500} and {@code 7500.00}) or the reference has extra
     * spaces. Works on invalid requests too.
     */
    public static String fingerprint(RecordPaymentRequest request) {
        StringBuilder text = new StringBuilder()
                .append("member=").append(request.memberId())
                .append("|method=").append(request.method())
                .append("|amount=").append(plain(request.amount()))
                .append("|reference=").append(request.reference() == null ? ""
                        : request.reference().strip());
        if (request.allocations() != null) {
            for (RecordPaymentRequest.Allocation a : request.allocations()) {
                text.append("|allocation=").append(a == null ? null
                        : a.invoiceId() + ":" + plain(a.amount()));
            }
        }
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(
                    sha256.digest(text.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is part of every JDK", e);
        }
    }

    private static void amount(String field, BigDecimal value, List<FieldErrorItem> errors) {
        if (value == null) {
            errors.add(error(field, REQUIRED, "Enter an amount."));
        } else if (Math.max(0, value.stripTrailingZeros().scale()) > MONEY_DECIMALS) {
            errors.add(error(field, INVALID_FORMAT, "Use at most 2 decimals."));
        } else if (value.signum() <= 0 || value.compareTo(InvoiceRules.MAX_AMOUNT) > 0) {
            errors.add(error(field, OUT_OF_RANGE, "Enter more than 0."));
        }
    }

    private static String plain(BigDecimal value) {
        return value == null ? "" : value.stripTrailingZeros().toPlainString();
    }

    private static FieldErrorItem error(String field, String code, String message) {
        return new FieldErrorItem(field, message, code);
    }
}
