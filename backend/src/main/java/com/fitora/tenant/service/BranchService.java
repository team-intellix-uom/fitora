package com.fitora.tenant.service;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.repository.BranchRepository;
import com.fitora.tenant.repository.TenantRepository;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

/**
 * Branches of the signed-in gym ({@code /api/v1/branches}). The tenant always comes from
 * {@link TenantContext}; the controller checks the role.
 */
@Service
@Transactional
public class BranchService {

    private final BranchRepository branches;
    private final TenantRepository tenants;
    private final Validator validator;
    private final Clock clock;
    private final ZoneId defaultZone;

    public BranchService(BranchRepository branches, TenantRepository tenants, Validator validator,
            Clock clock, ZoneId defaultBusinessZone) {
        this.branches = branches;
        this.tenants = tenants;
        this.validator = validator;
        this.clock = clock;
        this.defaultZone = defaultBusinessZone;
    }

    /**
     * The gym's branches by name, active and inactive.
     *
     * @param allowedBranchIds the caller's branches; empty means every branch (an owner)
     */
    @Transactional(readOnly = true)
    public List<Branch> listVisible(List<UUID> allowedBranchIds) {
        List<Branch> all = branches.findAllOfTenant(TenantContext.requireTenantId());
        if (allowedBranchIds.isEmpty()) {
            return all;
        }
        Set<UUID> allowed = Set.copyOf(allowedBranchIds);
        return all.stream().filter(b -> allowed.contains(b.getId())).toList();
    }

    /**
     * Adds an active branch. {@code timezone} defaults to the platform default
     * ({@code fitora.default-timezone}).
     *
     * @throws TenantRuleException {@code 400 VALIDATION_FAILED} or {@code 409 BRANCH_CODE_TAKEN}
     */
    public Branch create(BranchPatch patch) {
        UUID tenantId = lockCurrentTenant();
        BranchFields fields = new BranchFields(null, null, null, null, null, null).with(patch);
        if (fields.timezone() == null) {
            fields = new BranchFields(fields.name(), fields.code(), fields.address(),
                    fields.phone(), fields.email(), defaultZone.getId());
        }
        validate(fields);
        if (branches.existsByTenantIdAndCode(tenantId, fields.code())) {
            throw codeTaken();
        }
        Branch branch = new Branch(UUID.randomUUID(), tenantId, fields.name(), fields.code(),
                fields.address(), fields.phone(), fields.email(), fields.timezone(), now());
        return branches.saveAndFlush(branch);
    }

    /**
     * Changes the sent fields of a branch; absent fields are kept, {@code email: null} clears
     * the email.
     *
     * @throws TenantRuleException {@code 400 VALIDATION_FAILED}, {@code 404 BRANCH_NOT_FOUND}
     *     (also for another gym's branch), {@code 409 BRANCH_CODE_TAKEN} or
     *     {@code 422 LAST_ACTIVE_BRANCH}
     */
    public Branch update(UUID branchId, BranchPatch patch) {
        UUID tenantId = lockCurrentTenant();
        Branch branch = branches.findByIdAndTenantId(branchId, tenantId)
                .orElseThrow(TenantRuleException::branchNotFound);

        BranchFields fields = BranchFields.of(branch).with(patch);
        validate(fields);
        if (patch.active().present() && patch.active().value() == null) {
            throw TenantRuleException.validation(List.of(
                    new TenantRuleException.FieldProblem("active", FieldRules.REQUIRED)));
        }
        boolean active = patch.active().orElse(branch.isActive());

        if (branches.existsByTenantIdAndCodeAndIdNot(tenantId, fields.code(), branch.getId())) {
            throw codeTaken();
        }
        if (branch.isActive() && !active
                && !branches.existsByTenantIdAndActiveTrueAndIdNot(tenantId, branch.getId())) {
            throw TenantRuleException.rule("LAST_ACTIVE_BRANCH", "Last active branch",
                    "A gym needs at least one active branch.");
        }

        branch.update(fields.name(), fields.code(), fields.address(), fields.phone(),
                fields.email(), fields.timezone(), active, now());
        // TODO(F6): AuditService.record(...) once common's audit trail is merged.
        return branches.saveAndFlush(branch);
    }

    /**
     * The current tenant, with its row locked so branch writes of one gym run one at a time.
     *
     * @throws TenantRuleException {@code 404 TENANT_NOT_FOUND} when the gym doesn't exist (e.g.
     *     the dev tenant without the {@code dev} profile's seed)
     */
    private UUID lockCurrentTenant() {
        UUID tenantId = TenantContext.requireTenantId();
        tenants.lockById(tenantId).orElseThrow(TenantRuleException::tenantNotFound);
        return tenantId;
    }

    private void validate(BranchFields fields) {
        Set<ConstraintViolation<BranchFields>> violations = validator.validate(fields);
        if (!violations.isEmpty()) {
            throw TenantRuleException.validation(violations);
        }
    }

    private static TenantRuleException codeTaken() {
        return TenantRuleException.conflict("BRANCH_CODE_TAKEN", "Branch code taken",
                "Another branch of this gym already uses this code.", "code");
    }

    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }
}
