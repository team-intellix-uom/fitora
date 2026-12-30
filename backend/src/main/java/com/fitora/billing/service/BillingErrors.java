package com.fitora.billing.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;

import com.fitora.common.api.ApiException;
import com.fitora.common.api.BusinessRuleException;
import com.fitora.common.api.ConflictException;
import com.fitora.common.api.Money;
import com.fitora.common.api.NotFoundException;
import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;

/** The billing errors of docs/api/billing.md, as common's exceptions. */
public final class BillingErrors {

    public static final String BRANCH_REQUIRED = "BRANCH_REQUIRED";

    private BillingErrors() {
    }

    public static NotFoundException invoiceNotFound() {
        return new NotFoundException("INVOICE_NOT_FOUND", "Invoice not found", "No such invoice.");
    }

    public static NotFoundException memberNotFound() {
        return new NotFoundException("MEMBER_NOT_FOUND", "Member not found", "No such member.");
    }

    public static NotFoundException branchNotFound() {
        return new NotFoundException("BRANCH_NOT_FOUND", "Branch not found", "No such branch.");
    }

    public static NotFoundException paymentNotFound() {
        return new NotFoundException("PAYMENT_NOT_FOUND", "Payment not found", "No such payment.");
    }

    /** A missing {@code X-Branch-Id}, or one that is not a branch of this gym. */
    public static ApiException branchRequired() {
        return new ApiException(HttpStatus.BAD_REQUEST, BRANCH_REQUIRED, "Branch required",
                "Select one of your branches first (X-Branch-Id).");
    }

    /** A branch of this gym the caller is not assigned to, e.g. a receptionist's list filter. */
    public static ApiException branchForbidden() {
        return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                "You can't act in this branch.");
    }

    /** No new invoices for an archived member (the member module's code). */
    public static BusinessRuleException memberArchived() {
        return new BusinessRuleException("MEMBER_ARCHIVED", "Member archived",
                "This member is archived; restore them before invoicing.");
    }

    /** No new invoices for a member whose personal data was erased (the member module's code). */
    public static BusinessRuleException memberErased() {
        return new BusinessRuleException("MEMBER_ERASED", "Member erased",
                "This member's personal data was erased; they can't be invoiced.");
    }

    public static ApiException idempotencyKeyRequired() {
        return new ApiException(HttpStatus.BAD_REQUEST, "IDEMPOTENCY_KEY_REQUIRED",
                "Idempotency key required",
                "Send an Idempotency-Key header with a UUID, the same on every retry.");
    }

    public static ConflictException idempotencyKeyConflict() {
        return new ConflictException("IDEMPOTENCY_KEY_CONFLICT", "Idempotency key reused",
                "This Idempotency-Key was already used for a different payment.");
    }

    public static BusinessRuleException allocationMismatch(Money amount, Money allocated) {
        return new BusinessRuleException("ALLOCATION_MISMATCH", "Allocations don't add up",
                "The allocations add up to " + allocated + ", not the payment's " + amount + ".",
                Map.of("amount", amount, "allocated", allocated));
    }

    public static BusinessRuleException invoiceMemberMismatch(UUID invoiceId) {
        return new BusinessRuleException("INVOICE_MEMBER_MISMATCH", "Invoice of another member",
                "An invoice belongs to another member.", Map.of("invoiceId", invoiceId));
    }

    public static BusinessRuleException invoiceAlreadyPaid(UUID invoiceId) {
        return new BusinessRuleException("INVOICE_ALREADY_PAID", "Invoice already paid",
                "An invoice is already paid in full.", Map.of("invoiceId", invoiceId));
    }

    public static BusinessRuleException paymentExceedsBalance(UUID invoiceId, Money balanceDue) {
        return new BusinessRuleException("PAYMENT_EXCEEDS_BALANCE", "More than the balance",
                "An allocation is more than the invoice's balance of " + balanceDue + ".",
                Map.of("invoiceId", invoiceId, "balanceDue", balanceDue));
    }

    /** {@code 400 VALIDATION_FAILED} with every problem found. */
    public static ApiException validation(List<FieldErrorItem> errors) {
        return new ApiException(HttpStatus.BAD_REQUEST, GlobalExceptionHandler.VALIDATION_FAILED,
                "Validation failed", "Some fields are invalid.",
                Map.of("fieldErrors", List.copyOf(errors)));
    }

    /** {@code 400 VALIDATION_FAILED} with one problem, e.g. a request parameter. */
    public static ApiException validation(String field, String code, String message) {
        return validation(List.of(new FieldErrorItem(field, message, code)));
    }
}
