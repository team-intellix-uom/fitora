package com.fitora.crm.service;

/** {@code POST /leads/{id}/followups}: schedule one, or log a contact that just happened. */
public enum FollowUpAction {
    SCHEDULE,
    LOG
}
