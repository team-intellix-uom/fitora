package com.fitora.crm.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

/** The lead's pipeline rules and the fields its status keeps in step. */
class LeadTest {

    private static final Instant T0 = Instant.parse("2026-12-08T04:00:00Z");
    private static final Instant T1 = T0.plusSeconds(3600);

    static Lead lead() {
        return new Lead(UUID.randomUUID(), UUID.randomUUID(), new LeadDetails(UUID.randomUUID(),
                "Nimali", "Perera", "+94771234567", null, LeadSource.WALK_IN, null, null, null),
                null, T0);
    }

    @Test
    void startsNewWithItsDetails() {
        Lead lead = lead();
        assertThat(lead.getStatus()).isEqualTo(LeadStatus.NEW);
        assertThat(lead.getStatusChangedAt()).isEqualTo(T0);
        assertThat(lead.fullName()).isEqualTo("Nimali Perera");
        assertThat(lead.getConvertedMemberId()).isNull();
    }

    @Test
    void fullNameWithoutLastName() {
        Lead lead = lead();
        LeadDetails d = lead.details();
        lead.update(new LeadDetails(d.branchId(), "Nimali", null, d.phone(), null, d.source(),
                null, null, null), T1);
        assertThat(lead.fullName()).isEqualTo("Nimali");
    }

    @ParameterizedTest
    @EnumSource(LeadStatus.class)
    void convertedIsNeverAStatusTarget(LeadStatus from) {
        assertThat(from.canMoveTo(LeadStatus.CONVERTED)).isFalse();
    }

    @ParameterizedTest
    @EnumSource(LeadStatus.class)
    void convertedIsFinal(LeadStatus to) {
        assertThat(LeadStatus.CONVERTED.canMoveTo(to)).isFalse();
    }

    @Test
    void openStatusesMoveFreelyAndLostReopens() {
        for (LeadStatus from : LeadStatus.values()) {
            for (LeadStatus to : LeadStatus.values()) {
                boolean expected = from != LeadStatus.CONVERTED && to != LeadStatus.CONVERTED
                        && from != to;
                assertThat(from.canMoveTo(to)).as("%s -> %s", from, to).isEqualTo(expected);
            }
        }
    }

    @Test
    void lostKeepsTheReasonAndDropsTheNextFollowUp() {
        Lead lead = lead();
        lead.followUpsChanged(T1, null, T0);
        lead.moveTo(LeadStatus.LOST, "Moved away", T1);
        assertThat(lead.getStatus()).isEqualTo(LeadStatus.LOST);
        assertThat(lead.getLostReason()).isEqualTo("Moved away");
        assertThat(lead.getNextFollowUpAt()).isNull();
        assertThat(lead.getStatusChangedAt()).isEqualTo(T1);

        lead.moveTo(LeadStatus.CONTACTED, null, T1);
        assertThat(lead.getLostReason()).as("cleared on reopen").isNull();
    }

    @Test
    void refusesATransitionTheStatusDoesNotAllow() {
        Lead lead = lead();
        assertThatThrownBy(() -> lead.moveTo(LeadStatus.CONVERTED, null, T1))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> lead.moveTo(LeadStatus.NEW, null, T1))
                .as("same status").isInstanceOf(IllegalStateException.class);
    }

    @Test
    void conversionRecordsTheMemberOnceAndClearsLostReason() {
        Lead lead = lead();
        lead.moveTo(LeadStatus.LOST, "Too expensive", T0);
        UUID member = UUID.randomUUID();
        lead.markConverted(member, "MEM-000042", T1, T1);
        assertThat(lead.getStatus()).isEqualTo(LeadStatus.CONVERTED);
        assertThat(lead.getConvertedMemberId()).isEqualTo(member);
        assertThat(lead.getConvertedMemberNumber()).isEqualTo("MEM-000042");
        assertThat(lead.getConvertedAt()).isEqualTo(T1);
        assertThat(lead.getLostReason()).isNull();
        assertThatThrownBy(() -> lead.markConverted(UUID.randomUUID(), "MEM-000043", T1, T1))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void overdueWhenTheNextFollowUpIsPast() {
        Lead lead = lead();
        assertThat(lead.isOverdue(T1)).isFalse();
        lead.followUpsChanged(T0, null, T0);
        assertThat(lead.isOverdue(T1)).isTrue();
        assertThat(lead.isOverdue(T0)).as("due exactly now").isFalse();
    }
}
