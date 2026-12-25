package com.fitora.attendance.web;

import java.util.Map;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.service.AttendanceAccess;
import com.fitora.attendance.service.VisitQueryService;
import com.fitora.attendance.web.dto.MyVisitResponse;
import com.fitora.common.api.PageResponse;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/**
 * The signed-in member's own visits (docs/api/portal.md, {@code GET /attendance}), newest first,
 * at every branch. The member always comes from the caller, never from the request.
 */
@RestController
@RequestMapping("/api/v1/me/attendance")
public class MyAttendanceController {

    private final VisitQueryService queries;
    private final AttendanceAccess access;
    private final BranchApi branches;

    MyAttendanceController(VisitQueryService queries, AttendanceAccess access,
            BranchApi branches) {
        this.queries = queries;
        this.access = access;
        this.branches = branches;
    }

    @GetMapping
    public PageResponse<MyVisitResponse> mine(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        UUID memberId = access.requireMember();
        Page<Visit> visits = queries.mine(memberId, PageParams.pageable(page, size, null));
        Map<UUID, BranchSummary> names = branches.findBranches(
                visits.getContent().stream().map(Visit::getBranchId).distinct().toList());
        return PageResponse.from(visits, v -> MyVisitResponse.of(v,
                names.containsKey(v.getBranchId()) ? names.get(v.getBranchId()).name() : null));
    }
}
