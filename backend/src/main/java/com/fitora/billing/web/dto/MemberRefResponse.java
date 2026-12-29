package com.fitora.billing.web.dto;

import java.util.UUID;

/** {@code MemberRef}: the member as lists show them, read from the member module. */
public record MemberRefResponse(UUID id, String memberNumber, String fullName) {
}
