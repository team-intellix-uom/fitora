package com.fitora.crm.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadDetails;
import com.fitora.crm.domain.LeadSource;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberSummary;

/** What conversion sends to {@code MemberApi}, and when it refuses. */
class LeadConversionServiceTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID BRANCH = UUID.randomUUID();

    private final LeadAccess access = mock(LeadAccess.class);
    private final MemberApi memberApi = mock(MemberApi.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<MemberApi> provider = mock(ObjectProvider.class);
    private final LeadConversionService service = new LeadConversionService(access, provider);

    private static Lead lead() {
        return new Lead(UUID.randomUUID(), TENANT, new LeadDetails(BRANCH, "Nimali", "Perera",
                "+94771234567", null, LeadSource.WALK_IN, null, null, null), null,
                Instant.parse("2026-12-01T04:00:00Z"));
    }

    static ConvertLead body(UUID homeBranchId) {
        return new ConvertLead("Nimali", "Perera", null, "FEMALE", LocalDate.of(1996, 4, 2),
                "+94771234567", "nimali@example.com",
                new CreateMemberFromLead.Address("5 Lake Rd", null, "Kandy", null), "NIC",
                "199612345678", homeBranchId, null,
                List.of(new CreateMemberFromLead.EmergencyContact("Sunil Perera", "Father",
                        "+94771234568", null)));
    }

    @Test
    void sendsEveryFieldWithTheLeadIdAndTheLeadsBranchByDefault() {
        Lead lead = lead();
        when(provider.getIfAvailable()).thenReturn(memberApi);
        when(access.lock(lead.getId())).thenReturn(lead);
        MemberSummary created = new MemberSummary(UUID.randomUUID(), "MEM-000042", "Nimali",
                "Perera", null, null, MemberApiStatus.ACTIVE, BRANCH, "Colombo", null, false);
        when(memberApi.createFromLead(org.mockito.ArgumentMatchers.any())).thenReturn(created);

        assertThat(service.convert(lead.getId(), body(null))).isSameAs(created);

        ArgumentCaptor<CreateMemberFromLead> command =
                ArgumentCaptor.forClass(CreateMemberFromLead.class);
        verify(memberApi).createFromLead(command.capture());
        assertThat(command.getValue().leadId()).isEqualTo(lead.getId());
        assertThat(command.getValue().homeBranchId()).isEqualTo(BRANCH);
        assertThat(command.getValue().idNumber()).isEqualTo("199612345678");
        assertThat(command.getValue().emergencyContacts()).hasSize(1);
    }

    @Test
    void anotherHomeBranchMustBeUsable() {
        Lead lead = lead();
        UUID other = UUID.randomUUID();
        when(provider.getIfAvailable()).thenReturn(memberApi);
        when(access.lock(lead.getId())).thenReturn(lead);

        service.convert(lead.getId(), body(other));

        verify(access).requireUsableBranch(other, "homeBranchId");
    }

    @Test
    void refusesAConvertedLead() {
        Lead lead = lead();
        lead.markConverted(UUID.randomUUID(), "MEM-000001", Instant.now(), Instant.now());
        when(provider.getIfAvailable()).thenReturn(memberApi);
        when(access.lock(lead.getId())).thenReturn(lead);

        assertThatThrownBy(() -> service.convert(lead.getId(), body(null)))
                .isInstanceOfSatisfying(CrmRuleException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(e.getCode()).isEqualTo("LEAD_ALREADY_CONVERTED");
                });
        verifyNoInteractions(memberApi);
    }

    @Test
    void answers503WithoutTheMemberModule() {
        when(provider.getIfAvailable()).thenReturn(null);

        assertThatThrownBy(() -> service.convert(UUID.randomUUID(), body(null)))
                .isInstanceOfSatisfying(CrmRuleException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(e.getCode()).isEqualTo("MEMBER_MODULE_UNAVAILABLE");
                });
        verifyNoInteractions(access);
    }
}
