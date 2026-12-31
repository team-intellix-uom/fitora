package com.fitora.tenant.web;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.FieldRules;
import com.fitora.tenant.domain.Tenant;
import com.fitora.tenant.service.PlatformTenantService;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.service.TenantRuleException.FieldProblem;
import com.fitora.tenant.support.CallerRole;
import com.fitora.tenant.support.CurrentCaller;
import com.fitora.tenant.support.PageResponse;
import com.fitora.tenant.web.dto.BranchResponse;
import com.fitora.tenant.web.dto.ChangeTenantPlanRequest;
import com.fitora.tenant.web.dto.ChangeTenantStatusRequest;
import com.fitora.tenant.web.dto.RegisterTenantRequest;
import com.fitora.tenant.web.dto.TenantDetailResponse;
import com.fitora.tenant.web.dto.TenantStatusHistoryResponse;
import com.fitora.tenant.web.dto.TenantSummaryResponse;

/** Gyms on the platform (docs/api/tenant.md#platform-tenants-super_admin). SUPER_ADMIN only. */
@RestController
@RequestMapping("/api/v1/platform/tenants")
public class PlatformTenantController {

    static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> SORTABLE = Set.of("createdAt", "name", "slug");

    private final PlatformTenantService service;
    private final CurrentCaller caller;
    private final RequestValidator validator;

    public PlatformTenantController(PlatformTenantService service, CurrentCaller caller,
            RequestValidator validator) {
        this.service = service;
        this.caller = caller;
        this.validator = validator;
    }

    @PostMapping
    public ResponseEntity<TenantDetailResponse> register(
            @RequestBody(required = false) RegisterTenantRequest body) {
        requireSuperAdmin();
        Tenant tenant = service.register(validator.valid(body).toNewTenant());
        return ResponseEntity
                .created(URI.create("/api/v1/platform/tenants/" + tenant.getId()))
                .body(TenantDetailResponse.from(tenant, service.branchCount(tenant.getId())));
    }

    @GetMapping
    public PageResponse<TenantSummaryResponse> list(
            @RequestParam(required = false) TenantStatus status,
            @RequestParam(required = false) PlanCode plan,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort) {
        requireSuperAdmin();
        List<FieldProblem> problems = new ArrayList<>();
        if (page < 0) {
            problems.add(new FieldProblem("page", FieldRules.OUT_OF_RANGE));
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            problems.add(new FieldProblem("size", FieldRules.OUT_OF_RANGE));
        }
        Sort order = parseSort(sort, problems);
        if (!problems.isEmpty()) {
            throw TenantRuleException.validation(problems);
        }

        Page<Tenant> result = service.list(status, plan, search, PageRequest.of(page, size, order));
        Map<UUID, Long> counts = service.branchCounts(
                result.getContent().stream().map(Tenant::getId).toList());
        return PageResponse.of(result,
                t -> TenantSummaryResponse.from(t, counts.getOrDefault(t.getId(), 0L)));
    }

    @GetMapping("/{id}")
    public TenantDetailResponse get(@PathVariable UUID id) {
        requireSuperAdmin();
        Tenant tenant = service.get(id);
        return TenantDetailResponse.from(tenant, service.branchCount(id));
    }

    @GetMapping("/{id}/branches")
    public List<BranchResponse> branches(@PathVariable UUID id) {
        requireSuperAdmin();
        return service.branchesOf(id).stream().map(BranchResponse::from).toList();
    }

    @PatchMapping("/{id}/status")
    public TenantDetailResponse changeStatus(@PathVariable UUID id,
            @RequestBody(required = false) ChangeTenantStatusRequest body) {
        requireSuperAdmin();
        ChangeTenantStatusRequest request = validator.valid(body);
        Tenant tenant = service.changeStatus(id, request.action(), request.reason());
        return TenantDetailResponse.from(tenant, service.branchCount(id));
    }

    /** SRS FR-TEN-08. The same plan again is a no-op (200). */
    @PatchMapping("/{id}/plan")
    public TenantDetailResponse changePlan(@PathVariable UUID id,
            @RequestBody(required = false) ChangeTenantPlanRequest body) {
        requireSuperAdmin();
        ChangeTenantPlanRequest request = validator.valid(body);
        Tenant tenant = service.changePlan(id, request.plan(), request.reason());
        return TenantDetailResponse.from(tenant, service.branchCount(id));
    }

    /** Newest first, not paged (SRS FR-TEN-05). */
    @GetMapping("/{id}/status-history")
    public List<TenantStatusHistoryResponse> statusHistory(@PathVariable UUID id) {
        requireSuperAdmin();
        return service.statusHistory(id).stream().map(TenantStatusHistoryResponse::from).toList();
    }

    private void requireSuperAdmin() {
        if (!caller.hasRole(CallerRole.SUPER_ADMIN)) {
            throw TenantRuleException.forbidden();
        }
    }

    /** {@code field,asc|desc}; default {@code createdAt,desc}. Ties are broken by id. */
    private static Sort parseSort(String sort, List<FieldProblem> problems) {
        if (sort == null || sort.isBlank()) {
            return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));
        }
        String[] parts = sort.strip().split(",");
        String field = parts[0].strip();
        String direction = parts.length > 1 ? parts[1].strip().toLowerCase(Locale.ROOT) : "asc";
        if (parts.length > 2 || !SORTABLE.contains(field)
                || !(direction.equals("asc") || direction.equals("desc"))) {
            problems.add(new FieldProblem("sort", FieldRules.INVALID_SORT));
            return Sort.unsorted();
        }
        Sort.Order order = new Sort.Order(Sort.Direction.fromString(direction), field);
        if (field.equals("name")) {
            order = order.ignoreCase();
        }
        return Sort.by(order, Sort.Order.asc("id"));
    }
}
