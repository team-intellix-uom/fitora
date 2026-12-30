package com.fitora.billing.service;

import static com.fitora.common.web.GlobalExceptionHandler.INVALID_FORMAT;
import static com.fitora.common.web.GlobalExceptionHandler.OUT_OF_RANGE;
import static com.fitora.common.web.GlobalExceptionHandler.REQUIRED;
import static com.fitora.common.web.GlobalExceptionHandler.TOO_LONG;
import static com.fitora.common.web.GlobalExceptionHandler.TOO_SHORT;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.fitora.billing.api.DiscountType;
import com.fitora.billing.api.InvoiceTotals;
import com.fitora.billing.api.NewInvoiceLine;
import com.fitora.billing.api.PricingCalculator;
import com.fitora.common.api.Money;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;

/**
 * The field rules of a new invoice (docs/api/billing.md#post-invoices--service-invoice), for both
 * {@code POST /invoices} and {@code BillingApi.createInvoice}. Every problem is reported at once,
 * with paths such as {@code lines[0].discountValue}.
 *
 * <p>Numbers come in as {@link BigDecimal}, so a quantity of {@code 1.5} or a price of
 * {@code 0.005} is refused instead of being rounded.
 */
public final class InvoiceRules {

    public static final int MAX_LINES = 50;
    public static final int MAX_DESCRIPTION = 200;
    public static final int MAX_NOTES = 500;

    /** The largest amount a NUMERIC(12,2) column holds. */
    static final BigDecimal MAX_AMOUNT = new BigDecimal("9999999999.99");

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final int MONEY_DECIMALS = 2;

    /** An invoice as it was asked for, before any check. */
    public record Draft(UUID memberId, LocalDate issueDate, LocalDate dueDate, String notes,
            List<DraftLine> lines) {
    }

    /** One line as it was asked for. */
    public record DraftLine(String description, BigDecimal quantity, BigDecimal unitPrice,
            DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate) {

        static DraftLine of(NewInvoiceLine line) {
            return new DraftLine(line.description(), BigDecimal.valueOf(line.quantity()),
                    line.unitPrice() == null ? null : line.unitPrice().amount(),
                    line.discountType(), line.discountValue(), line.taxRate());
        }
    }

    private InvoiceRules() {
    }

    /**
     * The lines of a valid draft, ready for {@code Invoice}.
     *
     * @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED} with every problem
     */
    public static List<NewInvoiceLine> check(Draft draft) {
        return check(draft, List.of());
    }

    /**
     * As {@link #check(Draft)}, reporting {@code otherErrors} (the caller's own fields) together
     * with these.
     */
    public static List<NewInvoiceLine> check(Draft draft, List<FieldErrorItem> otherErrors) {
        List<FieldErrorItem> errors = new ArrayList<>(otherErrors);
        if (draft.memberId() == null) {
            errors.add(error("memberId", REQUIRED, "Choose a member."));
        }
        if (draft.issueDate() == null) {
            errors.add(error("issueDate", REQUIRED, "Enter the issue date."));
        }
        if (draft.dueDate() == null) {
            errors.add(error("dueDate", REQUIRED, "Enter the due date."));
        } else if (draft.issueDate() != null && draft.dueDate().isBefore(draft.issueDate())) {
            errors.add(error("dueDate", OUT_OF_RANGE,
                    "The due date can't be before the issue date."));
        }
        if (draft.notes() != null && draft.notes().length() > MAX_NOTES) {
            errors.add(error("notes", TOO_LONG, "Use at most " + MAX_NOTES + " characters."));
        }

        List<DraftLine> lines = draft.lines();
        List<NewInvoiceLine> valid = new ArrayList<>();
        if (lines == null) {
            errors.add(error("lines", REQUIRED, "Add at least one line."));
        } else if (lines.isEmpty()) {
            errors.add(error("lines", TOO_SHORT, "Add at least one line."));
        } else if (lines.size() > MAX_LINES) {
            errors.add(error("lines", TOO_LONG, "Use at most " + MAX_LINES + " lines."));
        } else {
            for (int i = 0; i < lines.size(); i++) {
                NewInvoiceLine line = checkLine("lines[" + i + "]", lines.get(i), errors);
                if (line != null) {
                    valid.add(line);
                }
            }
            if (valid.size() == lines.size() && !fits(valid)) {
                errors.add(error("lines", OUT_OF_RANGE, "The invoice total is too large."));
            }
        }

        if (!errors.isEmpty()) {
            throw BillingErrors.validation(errors);
        }
        return valid;
    }

    /** The line, or {@code null} when it has a problem (added to {@code errors}). */
    private static NewInvoiceLine checkLine(String path, DraftLine line,
            List<FieldErrorItem> errors) {
        if (line == null) {
            errors.add(error(path, REQUIRED, "This line is empty."));
            return null;
        }
        int before = errors.size();

        if (line.description() == null || line.description().isBlank()) {
            errors.add(error(path + ".description", REQUIRED, "Enter a description."));
        } else if (line.description().length() > MAX_DESCRIPTION) {
            errors.add(error(path + ".description", TOO_LONG,
                    "Use at most " + MAX_DESCRIPTION + " characters."));
        }

        BigDecimal quantity = line.quantity();
        boolean quantityOk = false;
        if (quantity == null) {
            errors.add(error(path + ".quantity", REQUIRED, "Enter a quantity."));
        } else if (decimals(quantity) > 0) {
            errors.add(error(path + ".quantity", INVALID_FORMAT, "Use a whole number."));
        } else if (quantity.compareTo(BigDecimal.ONE) < 0
                || quantity.compareTo(BigDecimal.valueOf(Integer.MAX_VALUE)) > 0) {
            errors.add(error(path + ".quantity", OUT_OF_RANGE, "Enter 1 or more."));
        } else {
            quantityOk = true;
        }

        BigDecimal unitPrice = line.unitPrice();
        boolean priceOk = false;
        if (unitPrice == null) {
            errors.add(error(path + ".unitPrice", REQUIRED, "Enter a price."));
        } else if (decimals(unitPrice) > MONEY_DECIMALS) {
            errors.add(error(path + ".unitPrice", INVALID_FORMAT, "Use at most 2 decimals."));
        } else if (unitPrice.signum() <= 0 || unitPrice.compareTo(MAX_AMOUNT) > 0) {
            errors.add(error(path + ".unitPrice", OUT_OF_RANGE, "Enter more than 0."));
        } else {
            priceOk = true;
        }

        String discountPath = path + ".discountValue";
        BigDecimal discount = line.discountValue();
        if (line.discountType() == null) {
            errors.add(error(path + ".discountType", REQUIRED, "Choose AMOUNT or PERCENT."));
        }
        if (discount == null) {
            errors.add(error(discountPath, REQUIRED, "Enter a discount (0 for none)."));
        } else if (decimals(discount) > MONEY_DECIMALS) {
            errors.add(error(discountPath, INVALID_FORMAT, "Use at most 2 decimals."));
        } else if (discount.signum() < 0) {
            errors.add(error(discountPath, OUT_OF_RANGE, "Enter 0 or more."));
        } else if (line.discountType() == DiscountType.PERCENT
                && discount.compareTo(HUNDRED) > 0) {
            errors.add(error(discountPath, OUT_OF_RANGE, "A percentage is at most 100."));
        } else if (line.discountType() == DiscountType.AMOUNT && quantityOk && priceOk
                && discount.compareTo(unitPrice.multiply(quantity)) > 0) {
            errors.add(error(discountPath, OUT_OF_RANGE,
                    "The discount can't be more than quantity × unit price."));
        }

        BigDecimal taxRate = line.taxRate();
        if (taxRate == null) {
            errors.add(error(path + ".taxRate", REQUIRED, "Enter a tax rate (0 for none)."));
        } else if (decimals(taxRate) > MONEY_DECIMALS) {
            errors.add(error(path + ".taxRate", INVALID_FORMAT, "Use at most 2 decimals."));
        } else if (taxRate.signum() < 0 || taxRate.compareTo(HUNDRED) > 0) {
            errors.add(error(path + ".taxRate", OUT_OF_RANGE, "Enter 0 to 100."));
        }

        if (errors.size() > before) {
            return null;
        }
        return new NewInvoiceLine(line.description(), quantity.intValueExact(),
                Money.of(unitPrice), line.discountType(), discount, taxRate);
    }

    /** Every line subtotal and the invoice's sums fit the NUMERIC(12,2) columns. */
    private static boolean fits(List<NewInvoiceLine> lines) {
        BigDecimal subtotal = BigDecimal.ZERO;
        for (NewInvoiceLine line : lines) {
            BigDecimal lineSubtotal = line.unitPrice().amount()
                    .multiply(BigDecimal.valueOf(line.quantity()));
            if (lineSubtotal.compareTo(MAX_AMOUNT) > 0) {
                return false;
            }
            subtotal = subtotal.add(lineSubtotal);
        }
        if (subtotal.compareTo(MAX_AMOUNT) > 0) {
            return false;
        }
        InvoiceTotals totals = PricingCalculator.totals(
                lines.stream().map(NewInvoiceLine::priceLine).toList());
        return totals.total().amount().compareTo(MAX_AMOUNT) <= 0
                && totals.lines().stream().map(a -> a.lineTotal().amount())
                        .allMatch(total -> total.compareTo(MAX_AMOUNT) <= 0);
    }

    /** Decimal places that matter: {@code 2500.0} has 0, {@code 7.25} has 2. */
    private static int decimals(BigDecimal value) {
        return Math.max(0, value.stripTrailingZeros().scale());
    }

    private static FieldErrorItem error(String field, String code, String message) {
        return new FieldErrorItem(field, message, code);
    }
}
