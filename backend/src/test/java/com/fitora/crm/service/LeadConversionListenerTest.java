package com.fitora.crm.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.fitora.common.api.TenantContext;
import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadDetails;
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadRepository;
import com.fitora.member.events.MemberCreatedEvent;

/** How the listener turns {@code MemberCreatedEvent} into a CONVERTED lead. */
class LeadConversionListenerTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-12-08T10:00:00Z");
    private static final Instant CREATED = NOW.minusSeconds(5);

    private final LeadRepository leads = mock(LeadRepository.class);
    private final LeadService leadService = mock(LeadService.class);
    private final LeadConversionListener listener = new LeadConversionListener(leads, leadService,
            new CrmTime(Clock.fixed(NOW, ZoneOffset.UTC), ZoneId.of("Asia/Colombo")));

    private static Lead lead() {
        return new Lead(UUID.randomUUID(), TENANT, new LeadDetails(UUID.randomUUID(), "Nimali",
                null, "+94771234567", null, LeadSource.PHONE, null, null, null), null,
                NOW.minusSeconds(86_400));
    }

    private static MemberCreatedEvent event(UUID memberId, UUID leadId) {
        return new MemberCreatedEvent(memberId, TENANT, "MEM-000042", UUID.randomUUID(), leadId,
                CREATED);
    }

    @Test
    void runsBeforeCommitInsideTheRegisteringTransaction() throws Exception {
        Method handler = LeadConversionListener.class.getMethod("onMemberCreated",
                MemberCreatedEvent.class);
        TransactionalEventListener annotation =
                handler.getAnnotation(TransactionalEventListener.class);
        assertThat(annotation.phase()).isEqualTo(TransactionPhase.BEFORE_COMMIT);
        assertThat(annotation.fallbackExecution()).isFalse();
    }

    @Test
    void marksTheLeadConvertedAndCancelsItsFollowUps() {
        Lead lead = lead();
        UUID member = UUID.randomUUID();
        when(leads.lockByIdAndTenantId(lead.getId(), TENANT)).thenAnswer(inv -> {
            assertThat(TenantContext.currentTenantId()).as("tenant bound").contains(TENANT);
            return Optional.of(lead);
        });

        listener.onMemberCreated(event(member, lead.getId()));

        assertThat(lead.getStatus()).isEqualTo(LeadStatus.CONVERTED);
        assertThat(lead.getConvertedMemberId()).isEqualTo(member);
        assertThat(lead.getConvertedMemberNumber()).isEqualTo("MEM-000042");
        assertThat(lead.getConvertedAt()).isEqualTo(CREATED);
        verify(leadService).cancelScheduled(lead, NOW);
        verify(leads).saveAndFlush(lead);
        assertThat(TenantContext.currentTenantId()).as("unbound afterwards").isEmpty();
    }

    @Test
    void ignoresADeskRegistration() {
        listener.onMemberCreated(event(UUID.randomUUID(), null));
        verifyNoInteractions(leads, leadService);
    }

    @Test
    void ignoresAnUnknownLead() {
        UUID leadId = UUID.randomUUID();
        when(leads.lockByIdAndTenantId(leadId, TENANT)).thenReturn(Optional.empty());
        listener.onMemberCreated(event(UUID.randomUUID(), leadId));
        verify(leads, never()).saveAndFlush(any());
    }

    @Test
    void theSameEventTwiceChangesNothing() {
        Lead lead = lead();
        UUID member = UUID.randomUUID();
        lead.markConverted(member, "MEM-000042", CREATED, CREATED);
        when(leads.lockByIdAndTenantId(lead.getId(), TENANT)).thenReturn(Optional.of(lead));

        listener.onMemberCreated(event(member, lead.getId()));

        verify(leads, never()).saveAndFlush(any());
        verifyNoInteractions(leadService);
    }

    @Test
    void aSecondMemberForAConvertedLeadRollsTheRegistrationBack() {
        Lead lead = lead();
        lead.markConverted(UUID.randomUUID(), "MEM-000001", CREATED, CREATED);
        when(leads.lockByIdAndTenantId(lead.getId(), TENANT)).thenReturn(Optional.of(lead));

        assertThatThrownBy(() -> listener.onMemberCreated(event(UUID.randomUUID(), lead.getId())))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("already converted");
    }
}
