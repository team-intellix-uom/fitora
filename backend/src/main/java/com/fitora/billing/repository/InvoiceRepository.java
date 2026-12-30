package com.fitora.billing.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.fitora.billing.domain.Invoice;

import jakarta.persistence.LockModeType;

/** Invoices. Every query takes the tenant: an invoice of another tenant is never found. */
public interface InvoiceRepository extends JpaRepository<Invoice, UUID>,
        JpaSpecificationExecutor<Invoice> {

    /** With its lines, for the detail view. */
    @EntityGraph(attributePaths = "items")
    Optional<Invoice> findByIdAndTenantId(UUID id, UUID tenantId);

    /**
     * Locks the invoices of {@code ids} ({@code SELECT ... FOR UPDATE}) until the transaction ends,
     * so concurrent payments of the same invoice run one after the other. Always in id order, so
     * two payments of overlapping invoices can't deadlock. Ids of another tenant are left out.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Invoice i where i.tenantId = :tenantId and i.id in :ids order by i.id")
    List<Invoice> findForUpdate(@Param("tenantId") UUID tenantId,
            @Param("ids") Collection<UUID> ids);

    /** The numbers of the invoices among {@code ids}, e.g. for a page of payments. */
    @Query("select new com.fitora.billing.repository.InvoiceNumberRow(i.id, i.number)"
            + " from Invoice i where i.tenantId = :tenantId and i.id in :ids")
    List<InvoiceNumberRow> findNumbers(@Param("tenantId") UUID tenantId,
            @Param("ids") Collection<UUID> ids);

    /**
     * What the member owes over their open invoices; {@code overdueAmount} is the part due before
     * {@code today}. Zeros (and no date) when nothing is open.
     */
    @Query("select new com.fitora.billing.repository.BalanceRow("
            + " count(i),"
            + " coalesce(sum(i.total - i.amountPaid), 0),"
            + " coalesce(sum(case when i.dueDate < :today then i.total - i.amountPaid end), 0),"
            + " min(i.dueDate))"
            + " from Invoice i where i.tenantId = :tenantId and i.memberId = :memberId"
            + " and i.status <> com.fitora.billing.api.InvoiceStatus.PAID")
    BalanceRow balance(@Param("tenantId") UUID tenantId, @Param("memberId") UUID memberId,
            @Param("today") LocalDate today);
}
