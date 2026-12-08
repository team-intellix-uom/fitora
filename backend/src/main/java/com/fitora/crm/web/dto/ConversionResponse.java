package com.fitora.crm.web.dto;

import java.util.UUID;

/** Answer of {@code POST /leads/{id}/convert}: the converted lead and its new member. */
public record ConversionResponse(LeadResponse lead, MemberRef member) {

    public record MemberRef(UUID id, String memberNumber, String fullName) {
    }
}
