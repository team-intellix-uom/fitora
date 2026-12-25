package com.fitora.attendance.service;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.fitora.attendance.support.AttendanceCaller;
import com.fitora.attendance.support.AttendanceRole;
import com.fitora.common.api.ApiException;

/**
 * Role checks of docs/api/attendance.md#roles: the front desk (check-in, check-out, member
 * lookup) is for owners and receptionists; the reads also for trainers; a member's own visits
 * only for that member.
 */
@Component
public class AttendanceAccess {

    private final AttendanceCaller caller;

    public AttendanceAccess(AttendanceCaller caller) {
        this.caller = caller;
    }

    /** Check-in, check-out and member lookup. */
    public void requireFrontDesk() {
        require(AttendanceRole.OWNER, AttendanceRole.RECEPTIONIST);
    }

    /** Occupancy, today, history, summary and export. */
    public void requireReader() {
        require(AttendanceRole.OWNER, AttendanceRole.RECEPTIONIST, AttendanceRole.TRAINER);
    }

    /** {@code /me/attendance}: the signed-in member's own record. */
    public UUID requireMember() {
        require(AttendanceRole.MEMBER);
        UUID memberId = caller.memberId();
        if (memberId == null) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                    "This account has no member record.");
        }
        return memberId;
    }

    private void require(AttendanceRole... roles) {
        if (!caller.hasRole(roles)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Forbidden",
                    "Your role may not do this.");
        }
    }
}
