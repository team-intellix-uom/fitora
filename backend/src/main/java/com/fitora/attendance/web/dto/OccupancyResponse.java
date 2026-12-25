package com.fitora.attendance.web.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * {@code Occupancy} of docs/api/attendance.md#types.
 *
 * @param current open visits (checked in, not out)
 * @param capacity {@code null}: branches have no configured capacity yet
 */
public record OccupancyResponse(UUID branchId, long current, Integer capacity, Instant asOf) {
}
