package com.fitora.reporting.api;

/** The dashboards served by {@code GET /api/v1/dashboards/{role}} (lower case in the path). */
public enum DashboardRole {
    PLATFORM,
    OWNER,
    RECEPTION,
    FINANCE,
    TRAINER
}
