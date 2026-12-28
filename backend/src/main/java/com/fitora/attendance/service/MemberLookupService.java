package com.fitora.attendance.service;

import java.util.List;

import org.springframework.stereotype.Service;

import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberPickerItem;

/**
 * The reception check-in panel's member search ({@code GET /attendance/member-lookup} of
 * docs/api/attendance.md), delegated to the member module's picker: name, number or phone.
 *
 * <p>The picker leaves archived members out (Requests in docs/contracts.md), so they can only be
 * checked in, and refused, by card until it can include them.
 */
@Service
public class MemberLookupService {

    public static final int MIN_LENGTH = 2;
    public static final int MAX_RESULTS = 10;

    private final MemberApi members;

    public MemberLookupService(MemberApi members) {
        this.members = members;
    }

    /**
     * At most {@value #MAX_RESULTS} members matching {@code q}.
     *
     * @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED} ({@code q},
     *     {@code TOO_SHORT}) for fewer than {@value #MIN_LENGTH} characters
     */
    public List<MemberPickerItem> lookup(String q) {
        String query = q == null ? "" : q.strip();
        if (query.length() < MIN_LENGTH) {
            throw AttendanceValidation.failed("q", GlobalExceptionHandler.TOO_SHORT,
                    "Type at least " + MIN_LENGTH + " characters.");
        }
        return members.searchForPicker(query, MAX_RESULTS);
    }
}
