package com.fitora.crm.domain;

import java.util.UUID;

/** The editable details of a lead, already normalised and checked by the service. */
public record LeadDetails(
        UUID branchId,
        String firstName,
        String lastName,
        String phone,
        String email,
        LeadSource source,
        String sourceDetail,
        String interest,
        String notes) {
}
