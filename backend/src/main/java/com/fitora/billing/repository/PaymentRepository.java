package com.fitora.billing.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.billing.domain.Payment;

/** Payments. Every query takes the tenant: a payment of another tenant is never found. */
public interface PaymentRepository extends JpaRepository<Payment, UUID>,
        JpaSpecificationExecutor<Payment> {

    /** With its allocations. */
    @EntityGraph(attributePaths = "allocations")
    Optional<Payment> findByIdAndTenantId(UUID id, UUID tenantId);

    /** The payments of one invoice, oldest first ({@code payments[]} of the invoice detail). */
    @Query("select new com.fitora.billing.repository.InvoicePaymentRow("
            + " p.id, p.number, p.method, p.paidAt, a.amount)"
            + " from Payment p join p.allocations a"
            + " where p.tenantId = :tenantId and a.invoiceId = :invoiceId"
            + " order by p.paidAt, p.number")
    List<InvoicePaymentRow> findByInvoice(@Param("tenantId") UUID tenantId,
            @Param("invoiceId") UUID invoiceId);
}
