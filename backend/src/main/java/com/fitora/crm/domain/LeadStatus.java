package com.fitora.crm.domain;

import java.util.Set;

/**
 * Where a lead is in the pipeline (docs/api/crm.md). {@code NEW}, {@code CONTACTED} and
 * {@code TRIAL} are open; {@code CONVERTED} is final and {@code LOST} can be reopened.
 */
public enum LeadStatus {
    NEW,
    CONTACTED,
    TRIAL,
    CONVERTED,
    LOST;

    /** The open statuses, the default of the list. */
    public static final Set<LeadStatus> OPEN = Set.of(NEW, CONTACTED, TRIAL);

    public boolean isOpen() {
        return OPEN.contains(this);
    }

    /**
     * Whether {@code PATCH /leads/{id}/status} may move a lead from this status to {@code target}.
     * {@code CONVERTED} is never a target there (only conversion sets it) and never a source.
     */
    public boolean canMoveTo(LeadStatus target) {
        return this != CONVERTED && target != CONVERTED && target != this;
    }
}
