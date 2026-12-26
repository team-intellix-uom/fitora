package com.fitora.attendance.web;

import java.util.UUID;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.service.AttendanceAccess;
import com.fitora.attendance.service.BranchScope;
import com.fitora.attendance.service.CheckInService;
import com.fitora.attendance.web.dto.CheckInRequest;
import com.fitora.attendance.web.dto.CheckInResultResponse;
import com.fitora.attendance.web.dto.VisitResponse;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

/**
 * Front-desk attendance of the signed-in gym (docs/api/attendance.md). The gym comes from the
 * access token; the branch from {@code X-Branch-Id}, which must be one of the caller's.
 */
@RestController
@RequestMapping("/api/v1/attendance")
public class AttendanceController {

    static final String BRANCH_HEADER = "X-Branch-Id";

    private final CheckInService checkIns;
    private final AttendanceAccess access;
    private final BranchScope branchScope;
    private final BranchApi branches;

    AttendanceController(CheckInService checkIns, AttendanceAccess access, BranchScope branchScope,
            BranchApi branches) {
        this.checkIns = checkIns;
        this.access = access;
        this.branchScope = branchScope;
        this.branches = branches;
    }

    /** {@code 200} for granted and denied decisions alike. */
    @PostMapping("/check-in")
    public CheckInResultResponse checkIn(
            @RequestHeader(value = BRANCH_HEADER, required = false) String branchHeader,
            @RequestBody(required = false) CheckInRequest body) {
        access.requireFrontDesk();
        UUID branchId = branchScope.require(branchHeader);
        CheckInRequest request = body == null ? new CheckInRequest(null, null) : body;
        return CheckInResultResponse.of(
                checkIns.checkIn(branchId, request.qrToken(), request.memberId()));
    }

    @PostMapping("/{visitId}/check-out")
    public VisitResponse checkOut(
            @RequestHeader(value = BRANCH_HEADER, required = false) String branchHeader,
            @PathVariable UUID visitId) {
        access.requireFrontDesk();
        UUID branchId = branchScope.require(branchHeader);
        Visit visit = checkIns.checkOut(branchId, visitId);
        return VisitResponse.of(visit, branchName(branchId));
    }

    private String branchName(UUID branchId) {
        return branches.findBranch(branchId).map(BranchSummary::name).orElse(null);
    }
}
