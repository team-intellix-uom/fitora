package com.fitora.attendance.web.dto;

import java.util.UUID;

/**
 * Body of {@code POST /attendance/check-in}: exactly one of a scanned card's {@code qrToken} or the
 * {@code memberId} from a staff search.
 */
public record CheckInRequest(String qrToken, UUID memberId) {
}
