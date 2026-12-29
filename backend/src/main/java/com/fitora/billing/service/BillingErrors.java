package com.fitora.billing.service;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.common.api.ApiException;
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

    /** A missing {@code X-Branch-Id}, or one that is not a branch of this gym. */
    public static ApiException branchRequired() {
        return new ApiException(HttpStatus.BAD_REQUEST, BRANCH_REQUIRED, "Branch required",
                "Select one of your branches first (X-Branch-Id).");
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
