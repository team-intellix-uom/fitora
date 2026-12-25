package com.fitora.attendance.web;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.Visit;
import com.fitora.attendance.domain.VisitStatus;
import com.fitora.attendance.service.AttendanceAccess;
import com.fitora.attendance.service.AttendanceTime;
import com.fitora.attendance.service.BranchScope;
import com.fitora.attendance.service.MemberLookupService;
import com.fitora.attendance.service.VisitQuery;
import com.fitora.attendance.service.VisitQueryService;
import com.fitora.attendance.web.dto.DailySummaryResponse;
import com.fitora.attendance.web.dto.MemberSummaryResponse;
import com.fitora.attendance.web.dto.OccupancyResponse;
import com.fitora.attendance.web.dto.VisitResponse;
import com.fitora.common.api.PageResponse;
import com.fitora.common.web.CsvExportUtil;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.api.BranchSummary;

import jakarta.servlet.http.HttpServletResponse;

/**
 * Attendance reads of the signed-in gym (docs/api/attendance.md): occupancy, today, history,
 * export and daily summary of the {@code X-Branch-Id} branch, for owners, receptionists and
 * trainers; and the front desk's member lookup, which is gym-wide and needs no branch.
 */
@RestController
@RequestMapping("/api/v1/attendance")
public class VisitController {

    static final List<String> CSV_HEADER = List.of("Member number", "Member name", "Branch",
            "Checked in", "Checked out", "Method");
    private static final DateTimeFormatter CSV_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final VisitQueryService queries;
    private final MemberLookupService lookup;
    private final AttendanceAccess access;
    private final BranchScope branchScope;
    private final BranchApi branches;
    private final AttendanceTime time;

    VisitController(VisitQueryService queries, MemberLookupService lookup,
            AttendanceAccess access, BranchScope branchScope, BranchApi branches,
            AttendanceTime time) {
        this.queries = queries;
        this.lookup = lookup;
        this.access = access;
        this.branchScope = branchScope;
        this.branches = branches;
        this.time = time;
    }

    @GetMapping("/occupancy")
    public OccupancyResponse occupancy(
            @RequestHeader(value = AttendanceController.BRANCH_HEADER, required = false)
            String branchHeader) {
        UUID branchId = readerBranch(branchHeader);
        return new OccupancyResponse(branchId, queries.occupancy(branchId), null, time.now());
    }

    /** Today's ({@code Asia/Colombo}) visits, newest check-in first. */
    @GetMapping("/today")
    public PageResponse<VisitResponse> today(
            @RequestHeader(value = AttendanceController.BRANCH_HEADER, required = false)
            String branchHeader,
            @RequestParam(required = false) VisitStatus status,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        UUID branchId = readerBranch(branchHeader);
        String branchName = branchName(branchId);
        return PageResponse.from(
                queries.today(branchId, status, PageParams.pageable(page, size, null)),
                v -> VisitResponse.of(v, branchName));
    }

    @GetMapping("/visits")
    public PageResponse<VisitResponse> visits(
            @RequestHeader(value = AttendanceController.BRANCH_HEADER, required = false)
            String branchHeader,
            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID memberId,
            @RequestParam(required = false) CheckInMethod method,
            @RequestParam(required = false) VisitStatus status,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        UUID branchId = readerBranch(branchHeader);
        String branchName = branchName(branchId);
        VisitQuery query = new VisitQuery(from, to, search, memberId, method, status);
        return PageResponse.from(
                queries.list(branchId, query, PageParams.pageable(page, size, sort)),
                v -> VisitResponse.of(v, branchName));
    }

    /** The history's filters, no paging; at most 10 000 rows (else 422 EXPORT_TOO_LARGE). */
    @GetMapping("/visits/export")
    public void export(
            @RequestHeader(value = AttendanceController.BRANCH_HEADER, required = false)
            String branchHeader,
            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID memberId,
            @RequestParam(required = false) CheckInMethod method,
            @RequestParam(required = false) VisitStatus status,
            HttpServletResponse response) throws IOException {
        UUID branchId = readerBranch(branchHeader);
        String branchName = branchName(branchId);
        List<Visit> rows = queries.export(branchId,
                new VisitQuery(from, to, search, memberId, method, status));
        String filename = "attendance-" + (from == null ? "all" : from) + "-"
                + (to == null ? "all" : to) + ".csv";
        CsvExportUtil.write(response, filename, CSV_HEADER,
                rows.stream().map(v -> csvRow(v, branchName, time.zone())));
    }

    /** Default {@code date}: today ({@code Asia/Colombo}). */
    @GetMapping("/summary/daily")
    public DailySummaryResponse dailySummary(
            @RequestHeader(value = AttendanceController.BRANCH_HEADER, required = false)
            String branchHeader,
            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate date) {
        UUID branchId = readerBranch(branchHeader);
        return DailySummaryResponse.of(
                queries.dailySummary(branchId, date == null ? time.today() : date));
    }

    /** At most 10 members by name, member number or phone; {@code q} has 2 characters or more. */
    @GetMapping("/member-lookup")
    public List<MemberSummaryResponse> memberLookup(@RequestParam(required = false) String q) {
        access.requireFrontDesk();
        return lookup.lookup(q).stream().map(MemberSummaryResponse::of).toList();
    }

    private UUID readerBranch(String branchHeader) {
        access.requireReader();
        return branchScope.require(branchHeader);
    }

    private String branchName(UUID branchId) {
        return branches.findBranch(branchId).map(BranchSummary::name).orElse(null);
    }

    /** Times in {@code zone} as {@code yyyy-MM-dd HH:mm}; check-out empty while still in. */
    static List<Object> csvRow(Visit visit, String branchName, ZoneId zone) {
        List<Object> row = new ArrayList<>(6);
        row.add(visit.getMemberNumber());
        row.add(visit.getMemberName());
        row.add(branchName);
        row.add(csvTime(visit.getCheckedInAt(), zone));
        row.add(csvTime(visit.getCheckedOutAt(), zone));
        row.add(visit.getMethod().name());
        return row;
    }

    private static String csvTime(Instant instant, ZoneId zone) {
        return instant == null ? "" : CSV_TIME.format(instant.atZone(zone));
    }
}
