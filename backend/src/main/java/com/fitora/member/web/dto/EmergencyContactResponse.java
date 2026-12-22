package com.fitora.member.web.dto;

import java.util.UUID;

public record EmergencyContactResponse(UUID id, String name, String relationship, String phone,
        String alternatePhone) {
}
