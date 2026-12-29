package com.fitora.billing.web.dto;

import java.math.BigDecimal;
import java.util.UUID;

import com.fitora.billing.api.DiscountType;
import com.fitora.common.api.Money;

/**
 * {@code InvoiceItem} of docs/api/billing.md#types.
 *
 * @param discountValue an LKR amount or a percentage, see {@code discountType}
 * @param taxRate percent
 */
public record InvoiceItemResponse(
        UUID id,
        String description,
        int quantity,
        Money unitPrice,
        DiscountType discountType,
        BigDecimal discountValue,
        Money discountAmount,
        BigDecimal taxRate,
        Money lineSubtotal,
        Money lineTax,
        Money lineTotal) {
}
