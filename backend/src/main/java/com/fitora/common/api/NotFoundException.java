package com.fitora.common.api;

import org.springframework.http.HttpStatus;

/**
 * {@code 404}: no such record in this tenant. Also for a record of another tenant, so callers can't
 * tell the two apart.
 */
public class NotFoundException extends ApiException {

    /** {@code 404 NOT_FOUND}. */
    public NotFoundException(String detail) {
        this("NOT_FOUND", "Not found", detail);
    }

    /** {@code 404} with a specific code, e.g. {@code LEAD_NOT_FOUND}. */
    public NotFoundException(String code, String title, String detail) {
        super(HttpStatus.NOT_FOUND, code, title, detail);
    }
}
