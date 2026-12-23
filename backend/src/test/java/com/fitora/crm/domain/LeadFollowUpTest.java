package com.fitora.crm.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/** A follow-up is scheduled, then done or cancelled; nothing changes after that. */
class LeadFollowUpTest {

    private static final Instant T0 = Instant.parse("2026-12-08T04:00:00Z");
    private static final Instant DUE = T0.plusSeconds(86_400);

    private static LeadFollowUp scheduled() {
        return LeadFollowUp.scheduled(UUID.randomUUID(), UUID.randomUUID(), FollowUpChannel.CALL,
                DUE, "Ask about PT", null, T0);
    }

    @Test
    void completesWithOutcomeAndKeepsNotesUnlessGiven() {
        LeadFollowUp f = scheduled();
        f.complete(FollowUpOutcome.NO_ANSWER, null, DUE, null, DUE);
        assertThat(f.getStatus()).isEqualTo(FollowUpStatus.DONE);
        assertThat(f.getOutcome()).isEqualTo(FollowUpOutcome.NO_ANSWER);
        assertThat(f.getCompletedAt()).isEqualTo(DUE);
        assertThat(f.getNotes()).isEqualTo("Ask about PT");
        assertThat(f.isOverdue(DUE.plusSeconds(1))).as("done is never overdue").isFalse();
    }

    @Test
    void onlyAScheduledFollowUpChanges() {
        LeadFollowUp f = scheduled();
        f.cancel(T0);
        assertThat(f.getStatus()).isEqualTo(FollowUpStatus.CANCELLED);
        assertThatThrownBy(() -> f.cancel(T0)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> f.complete(FollowUpOutcome.REACHED, null, T0, null, T0))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> f.reschedule(FollowUpChannel.SMS, DUE, null, T0))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void loggedIsDoneWithoutADueTime() {
        LeadFollowUp f = LeadFollowUp.logged(UUID.randomUUID(), UUID.randomUUID(),
                FollowUpChannel.WHATSAPP, FollowUpOutcome.REACHED, T0, null, null, T0);
        assertThat(f.getStatus()).isEqualTo(FollowUpStatus.DONE);
        assertThat(f.getDueAt()).isNull();
        assertThat(f.isScheduled()).isFalse();
    }

    @Test
    void rescheduleReplacesChannelTimeAndNotes() {
        LeadFollowUp f = scheduled();
        f.reschedule(FollowUpChannel.VISIT, DUE.plusSeconds(60), null, T0);
        assertThat(f.getChannel()).isEqualTo(FollowUpChannel.VISIT);
        assertThat(f.getDueAt()).isEqualTo(DUE.plusSeconds(60));
        assertThat(f.getNotes()).isNull();
        assertThat(f.isOverdue(DUE.plusSeconds(61))).isTrue();
    }
}
