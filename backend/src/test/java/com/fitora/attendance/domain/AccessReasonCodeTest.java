package com.fitora.attendance.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Arrays;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class AccessReasonCodeTest {

    @Test
    void theCodesAreTheFrontendsInTheSameOrder() {
        // frontend/src/features/attendance/types.ts, ACCESS_REASON_CODES
        assertThat(Arrays.stream(AccessReasonCode.values()).map(Enum::name)).containsExactly(
                "OK", "NO_MEMBERSHIP", "NOT_STARTED", "EXPIRED", "FROZEN", "CANCELLED",
                "BRANCH_NOT_ALLOWED", "OUTSIDE_ALLOWED_TIME", "MEMBER_ARCHIVED");
    }

    @Test
    void onlyOkLetsTheMemberIn() {
        for (AccessReasonCode code : AccessReasonCode.values()) {
            assertThat(code.allowed()).as(code.name()).isEqualTo(code == AccessReasonCode.OK);
            assertThat(code.message()).as(code.name()).isNotBlank();
        }
    }

    @Test
    void anAllowedCheckInIsNoDeniedAttempt() {
        assertThatThrownBy(() -> new DeniedAttempt(UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), "MEM-000001", "Nimal Perera", AccessReasonCode.OK,
                CheckInMethod.QR, null, Instant.now()))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
