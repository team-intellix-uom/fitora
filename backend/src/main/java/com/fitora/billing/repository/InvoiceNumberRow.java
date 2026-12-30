package com.fitora.billing.repository;

import java.util.UUID;

/** An invoice's id and number, from {@link InvoiceRepository#findNumbers}. */
public record InvoiceNumberRow(UUID id, String number) {
}
