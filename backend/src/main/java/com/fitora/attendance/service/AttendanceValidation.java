package com.fitora.attendance.service;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.fitora.common.api.ApiException;
import com.fitora.common.web.GlobalExceptionHandler;
import com.fitora.common.web.GlobalExceptionHandler.FieldErrorItem;

/** {@code 400 VALIDATION_FAILED} with one {@code fieldErrors} entry, as the global handler has. */
public final class AttendanceValidation {

    private AttendanceValidation() {
    }

    /**
     * @param code a field code of {@link GlobalExceptionHandler}, e.g.
     *     {@link GlobalExceptionHandler#INVALID}
     */
    public static ApiException failed(String field, String code, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, GlobalExceptionHandler.VALIDATION_FAILED,
                "Validation failed", message,
                Map.of("fieldErrors", List.of(new FieldErrorItem(field, message, code))));
    }
}
