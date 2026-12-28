package com.fitora.attendance.service;

import java.time.LocalDate;
import java.util.UUID;

import com.fitora.attendance.domain.CheckInMethod;
import com.fitora.attendance.domain.VisitStatus;

/**
 * The filters of {@code GET /attendance/visits} and its export; every one is optional.
 *
 * @param from first business date (Asia/Colombo) of the check-in, inclusive
 * @param to last business date, inclusive; not before {@code from}
 * @param search member name, member number or phone; blank means none
 */
public record VisitQuery(LocalDate from, LocalDate to, String search, UUID memberId,
        CheckInMethod method, VisitStatus status) {

    public VisitQuery {
        search = search == null || search.isBlank() ? null : search.strip();
    }
}
