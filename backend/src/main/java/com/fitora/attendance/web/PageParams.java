package com.fitora.attendance.web;

import java.util.Locale;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import com.fitora.attendance.service.AttendanceValidation;
import com.fitora.common.web.GlobalExceptionHandler;

/**
 * {@code page}, {@code size} and {@code sort} of the attendance lists (docs/api/auth.md#paging):
 * {@code page} from 0, {@code size} 1 to {@value #MAX_SIZE} (default {@value #DEFAULT_SIZE}), and
 * {@code sort} only by {@code checkedInAt}, newest first by default.
 */
final class PageParams {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;

    private static final String SORTABLE = "checkedInAt";

    private PageParams() {
    }

    /** @throws com.fitora.common.api.ApiException {@code 400 VALIDATION_FAILED} */
    static Pageable pageable(Integer page, Integer size, String sort) {
        int p = page == null ? 0 : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 0) {
            throw AttendanceValidation.failed("page", GlobalExceptionHandler.OUT_OF_RANGE,
                    "page must be 0 or more.");
        }
        if (s < 1 || s > MAX_SIZE) {
            throw AttendanceValidation.failed("size", GlobalExceptionHandler.OUT_OF_RANGE,
                    "size must be between 1 and " + MAX_SIZE + ".");
        }
        Sort.Direction direction = Sort.Direction.DESC;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.strip().split(",");
            String dir = parts.length > 1 ? parts[1].strip().toLowerCase(Locale.ROOT) : "asc";
            if (parts.length > 2 || !parts[0].strip().equals(SORTABLE)
                    || !(dir.equals("asc") || dir.equals("desc"))) {
                throw AttendanceValidation.failed("sort", GlobalExceptionHandler.INVALID,
                        "sort must be checkedInAt,asc or checkedInAt,desc.");
            }
            direction = dir.equals("asc") ? Sort.Direction.ASC : Sort.Direction.DESC;
        }
        return PageRequest.of(p, s, Sort.by(direction, SORTABLE).and(Sort.by("id")));
    }
}
