package com.fitora.attendance.domain;

/** How a member was checked in: a scanned card ({@code qrToken}) or a staff search. */
public enum CheckInMethod {
    QR,
    MANUAL
}
