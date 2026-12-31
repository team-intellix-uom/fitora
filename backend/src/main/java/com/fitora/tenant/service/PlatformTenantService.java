package com.fitora.tenant.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.domain.Tenant;
import com.fitora.tenant.domain.TenantOwner;
import com.fitora.tenant.domain.TenantStatusAction;
import com.fitora.tenant.domain.TenantStatusHistory;
import com.fitora.tenant.events.TenantRegisteredEvent;
import com.fitora.tenant.events.TenantStatusChangedEvent;
import com.fitora.tenant.repository.BranchRepository;
import com.fitora.tenant.repository.TenantRepository;
import com.fitora.tenant.repository.TenantStatusHistoryRepository;
import com.fitora.tenant.repository.TenantSpecifications;

/**
 * Gyms on the platform ({@code /api/v1/platform/tenants}, {@code SUPER_ADMIN} only; the controller
 * checks the role). Not tenant-scoped.
 */
@Service
@Transactional
public class PlatformTenantService {

    private final TenantRepository tenants;
    private final BranchRepository branches;
    private final TenantStatusHistoryRepository history;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final ZoneId defaultZone;

    public PlatformTenantService(TenantRepository tenants, BranchRepository branches,
            TenantStatusHistoryRepository history,
            ApplicationEventPublisher events, Clock clock, ZoneId defaultBusinessZone) {
        this.tenants = tenants;
        this.branches = branches;
        this.history = history;
        this.events = events;
        this.clock = clock;
        this.defaultZone = defaultBusinessZone;
    }

    /**
     * Registers a gym with its {@code MAIN} branch and announces it with
     * {@link TenantRegisteredEvent}, from which auth creates and invites the owner.
     *
     * @throws TenantRuleException {@code 409 TENANT_SLUG_TAKEN} or {@code 409 OWNER_EMAIL_TAKEN}
     */
    public Tenant register(NewTenant request) {
        String slug = FieldRules.lowerTrimToNull(request.slug());
        String ownerEmail = FieldRules.lowerTrimToNull(request.ownerEmail());
        if (tenants.existsBySlug(slug)) {
            throw TenantRuleException.conflict("TENANT_SLUG_TAKEN", "Gym ID taken",
                    "Another gym already uses this slug.", "gym.slug");
        }
        // TODO(F5): also check auth's users once it exists ("already has an account").
        if (tenants.existsByOwner_Email(ownerEmail)) {
            throw TenantRuleException.conflict("OWNER_EMAIL_TAKEN", "Email taken",
                    "This email already has an account.", "owner.email");
        }

        Instant now = now();
        String timezone = defaultZone.getId();
        Tenant tenant = Tenant.register(UUID.randomUUID(), request.name(), slug,
                request.contactPhone(), request.address(), timezone, request.plan(),
                request.currency(), request.startTrial(),
                new TenantOwner(request.ownerFullName(), ownerEmail, request.ownerPhone()),
                now, LocalDate.now(clock.withZone(defaultZone)));
        tenants.saveAndFlush(tenant);

        Branch main = new Branch(UUID.randomUUID(), tenant.getId(), FieldRules.MAIN_BRANCH_NAME,
                FieldRules.MAIN_BRANCH_CODE, tenant.getAddress(), tenant.getContactPhone(), null,
                timezone, now);
        branches.saveAndFlush(main);
        recordHistory(tenant.getId(),
                TenantStatusHistory.registered(tenant.getStatus(), null, now));

        events.publishEvent(new TenantRegisteredEvent(tenant.getId(), tenant.getName(),
                tenant.getSlug(), tenant.getPlan(), tenant.getStatus(), main.getId(),
                tenant.getOwner().getFullName(), tenant.getOwner().getEmail(),
                tenant.getOwner().getPhone(), now));
        return tenant;
    }

    /** Filtered page of gyms; {@code null} filters match anything. */
    @Transactional(readOnly = true)
    public Page<Tenant> list(TenantStatus status, PlanCode plan, String search,
            Pageable pageable) {
        return tenants.findAll(TenantSpecifications.matching(status, plan, search), pageable);
    }

    /** @throws TenantRuleException {@code 404 TENANT_NOT_FOUND} */
    @Transactional(readOnly = true)
    public Tenant get(UUID tenantId) {
        return tenants.findById(tenantId).orElseThrow(TenantRuleException::tenantNotFound);
    }

    /**
     * A gym's branches by name.
     *
     * @throws TenantRuleException {@code 404 TENANT_NOT_FOUND}
     */
    @Transactional(readOnly = true)
    public List<Branch> branchesOf(UUID tenantId) {
        get(tenantId);
        return branches.findAllOfTenant(tenantId);
    }

    /** Active and inactive branches of one gym. */
    @Transactional(readOnly = true)
    public long branchCount(UUID tenantId) {
        return branches.countByTenantId(tenantId);
    }

    /** Branch counts by gym; gyms without branches are left out. */
    @Transactional(readOnly = true)
    public Map<UUID, Long> branchCounts(Collection<UUID> tenantIds) {
        if (tenantIds.isEmpty()) {
            return Map.of();
        }
        return branches.countByTenantIds(tenantIds).stream()
                .collect(Collectors.toMap(BranchRepository.TenantBranchCount::getTenantId,
                        BranchRepository.TenantBranchCount::getBranchCount));
    }

    /**
     * Suspends, re-activates or cancels a gym and announces it with
     * {@link TenantStatusChangedEvent}.
     *
     * Adds a status-history row in the same transaction.
     *
     * @param reason required for every action (SRS FR-TEN-07)
     * @throws TenantRuleException {@code 400} (reason missing), {@code 404 TENANT_NOT_FOUND} or
     *     {@code 422 INVALID_STATUS_TRANSITION}
     */
    public Tenant changeStatus(UUID tenantId, TenantStatusAction action, String reason) {
        String trimmedReason = FieldRules.trimToNull(reason);
        if (trimmedReason == null) {
            throw TenantRuleException.validation(
                    List.of(new TenantRuleException.FieldProblem("reason", FieldRules.REQUIRED)));
        }
        Tenant tenant = get(tenantId);
        TenantStatus previous = tenant.getStatus();
        TenantStatus next = action.nextStatus(previous).orElseThrow(() -> TenantRuleException.rule(
                "INVALID_STATUS_TRANSITION", "Status change not allowed",
                "A %s gym can't be %s.".formatted(describe(previous), describe(action))));

        Instant now = now();
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of(tenant.getTimezone())));
        tenant.changeStatus(action, next, trimmedReason, now, today);
        tenants.saveAndFlush(tenant);
        recordHistory(tenant.getId(),
                TenantStatusHistory.changed(action, previous, next, trimmedReason, null, now));
        // TODO(F6): AuditService.record(...) once common's audit trail is merged.
        events.publishEvent(new TenantStatusChangedEvent(tenant.getId(), previous, next,
                trimmedReason, now));
        return tenant;
    }

    /**
     * Moves a gym to another plan (SRS FR-TEN-08) and adds a {@code CHANGE_PLAN} history row in
     * the same transaction. The status and subscription dates stay as they are. The same plan
     * again changes nothing and adds no row.
     *
     * @param reason required (SRS FR-TEN-07 style); trimmed
     * @throws TenantRuleException {@code 400} (reason missing), {@code 404 TENANT_NOT_FOUND} or
     *     {@code 422 TENANT_CANCELLED}
     */
    public Tenant changePlan(UUID tenantId, PlanCode plan, String reason) {
        String trimmedReason = FieldRules.trimToNull(reason);
        if (trimmedReason == null) {
            throw TenantRuleException.validation(
                    List.of(new TenantRuleException.FieldProblem("reason", FieldRules.REQUIRED)));
        }
        Tenant tenant = get(tenantId);
        if (tenant.getStatus() == TenantStatus.CANCELLED) {
            throw TenantRuleException.rule("TENANT_CANCELLED", "Gym cancelled",
                    "A cancelled gym's plan can't be changed.");
        }
        PlanCode previous = tenant.getPlan();
        if (previous == plan) {
            return tenant;
        }

        Instant now = now();
        tenant.changePlan(plan, now);
        tenants.saveAndFlush(tenant);
        recordHistory(tenant.getId(), TenantStatusHistory.planChanged(tenant.getStatus(),
                previous, plan, trimmedReason, null, now));
        // TODO(F6): AuditService.record(...) once common's audit trail is merged.
        return tenant;
    }

    /**
     * A gym's status history, newest first (SRS FR-TEN-05).
     *
     * @throws TenantRuleException {@code 404 TENANT_NOT_FOUND}
     */
    @Transactional(readOnly = true)
    public List<TenantStatusHistory> statusHistory(UUID tenantId) {
        get(tenantId);
        return history.findAllOfTenant(tenantId);
    }

    /**
     * Saves a history row of {@code tenantId}. The Super Admin has no tenant, so the row gets its
     * tenant from {@link TenantContext} bound here.
     */
    private void recordHistory(UUID tenantId, TenantStatusHistory row) {
        // TODO(F5): changedBy = the signed-in Super Admin's user id once auth provides it.
        try (TenantContext.Scope scope = TenantContext.enter(tenantId)) {
            history.saveAndFlush(row);
        }
    }

    private Instant now() {
        // Microseconds, as PostgreSQL stores them, so responses match what is read back later.
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }

    private static String describe(TenantStatus status) {
        return status.name().toLowerCase(Locale.ROOT);
    }

    private static String describe(TenantStatusAction action) {
        return switch (action) {
            case ACTIVATE -> "activated";
            case SUSPEND -> "suspended";
            case CANCEL -> "cancelled";
        };
    }
}
