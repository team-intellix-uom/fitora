package com.fitora.crm.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.fitora.crm.domain.Lead;
import com.fitora.crm.domain.LeadDetails;
import com.fitora.crm.domain.LeadSource;
import com.fitora.crm.domain.LeadStatus;
import com.fitora.crm.repository.LeadSpecifications.FollowUpFilter;
import com.fitora.crm.service.CrmTime;
import com.fitora.crm.service.FollowUpService;
import com.fitora.crm.service.LeadAccess;
import com.fitora.crm.service.LeadConversionService;
import com.fitora.crm.service.LeadPatch;
import com.fitora.crm.service.LeadQuery;
import com.fitora.crm.service.LeadService;
import com.fitora.crm.service.QueueDue;
import com.fitora.crm.support.DevCrmCaller;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberValidationException;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.support.DevCurrentCaller;

/** {@code /api/v1/leads} request handling, without a database. */
@WebMvcTest({LeadController.class, LeadFollowUpController.class})
@Import({DevCrmCaller.class, DevCurrentCaller.class, RequestBodies.class, LeadResponses.class,
        LeadControllerWebTest.Time.class})
class LeadControllerWebTest {

    private static final UUID BRANCH = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    private static final UUID ID = UUID.randomUUID();
    private static final String ROLE = DevCrmCaller.ROLE_HEADER;

    @TestConfiguration
    static class Time {
        @Bean
        CrmTime crmTime() {
            return new CrmTime(Clock.fixed(Instant.parse("2026-12-08T10:00:00Z"), ZoneOffset.UTC),
                    ZoneId.of("Asia/Colombo"));
        }
    }

    @Autowired
    MockMvc mvc;

    @MockitoBean
    LeadService leads;

    @MockitoBean
    FollowUpService followUps;

    @MockitoBean
    LeadConversionService conversion;

    @MockitoBean
    LeadAccess access;

    @MockitoBean
    BranchApi branches;

    @Test
    void forbiddenRolesGet403BeforeTheBodyIsRead() throws Exception {
        for (String role : List.of("TRAINER", "FINANCE", "MEMBER", "SUPER_ADMIN")) {
            mvc.perform(post("/api/v1/leads").header(ROLE, role)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"source\":\"NOPE\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(get("/api/v1/leads/followups").header(ROLE, role))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(leads, followUps);
    }

    @Test
    void onlyAnOwnerDeletes() throws Exception {
        mvc.perform(delete("/api/v1/leads/{id}", ID).header(ROLE, "RECEPTIONIST"))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/leads/{id}", ID).header(ROLE, "OWNER"))
                .andExpect(status().isNoContent());
        verify(leads).delete(ID);
    }

    @Test
    void listReadsRepeatedFiltersPagingAndSort() throws Exception {
        when(access.listScope(BRANCH, null)).thenReturn(List.of(BRANCH));
        when(leads.list(any())).thenReturn(Page.empty());

        mvc.perform(get("/api/v1/leads").header(LeadController.BRANCH_HEADER, BRANCH)
                        .param("status", "NEW").param("status", "LOST")
                        .param("source", "WALK_IN").param("search", "nim")
                        .param("followUp", "OVERDUE").param("page", "1").param("size", "5")
                        .param("sort", "nextFollowUpAt,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());

        ArgumentCaptor<LeadQuery> query = ArgumentCaptor.forClass(LeadQuery.class);
        verify(leads).list(query.capture());
        LeadQuery q = query.getValue();
        assertThat(q.branchIds()).containsExactly(BRANCH);
        assertThat(q.statuses()).isEqualTo(Set.of(LeadStatus.NEW, LeadStatus.LOST));
        assertThat(q.sources()).isEqualTo(Set.of(LeadSource.WALK_IN));
        assertThat(q.search()).isEqualTo("nim");
        assertThat(q.followUp()).isEqualTo(FollowUpFilter.OVERDUE);
        assertThat(q.pageable().getPageNumber()).isEqualTo(1);
        assertThat(q.pageable().getPageSize()).isEqualTo(5);
        assertThat(q.pageable().getSort())
                .isEqualTo(Sort.by(Sort.Order.asc("nextFollowUpAt"), Sort.Order.asc("id")));
    }

    @Test
    void listDefaultsToNewestFirstWithServerDefaultStatuses() throws Exception {
        when(leads.list(any())).thenReturn(new PageImpl<>(List.<Lead>of()));
        mvc.perform(get("/api/v1/leads")).andExpect(status().isOk());

        ArgumentCaptor<LeadQuery> query = ArgumentCaptor.forClass(LeadQuery.class);
        verify(leads).list(query.capture());
        assertThat(query.getValue().statuses()).as("open ones, chosen by the service").isEmpty();
        assertThat(query.getValue().pageable().getSort())
                .isEqualTo(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id")));
    }

    @Test
    void badQueryParametersAreFieldErrors() throws Exception {
        mvc.perform(get("/api/v1/leads").param("status", "MAYBE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("status"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        mvc.perform(get("/api/v1/leads").param("sort", "phone,asc"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_SORT"));
        mvc.perform(get("/api/v1/leads").param("size", "500"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("size"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("OUT_OF_RANGE"));
        mvc.perform(get("/api/v1/leads/followups").param("due", "SOON"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("due"));
    }

    @Test
    void wrongTypesInABodyNameTheirPath() throws Exception {
        mvc.perform(post("/api/v1/leads").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Nimali\",\"firstFollowUp\":{\"dueAt\":\"soon\"}}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("firstFollowUp.dueAt"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        mvc.perform(patch("/api/v1/leads/{id}/status", ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"WON\"}"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("status"));
        verifyNoInteractions(leads);
    }

    @Test
    void patchKeepsNullApartFromLeftOut() throws Exception {
        when(leads.update(eq(ID), any())).thenReturn(new Lead(ID, UUID.randomUUID(),
                new LeadDetails(BRANCH, "Nimali", null, "+94771234567", null, LeadSource.REFERRAL,
                        null, null, null), null, Instant.parse("2026-12-08T04:00:00Z")));
        mvc.perform(patch("/api/v1/leads/{id}", ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lastName\":null,\"source\":\"REFERRAL\"}"))
                .andExpect(status().isOk());

        ArgumentCaptor<LeadPatch> patch = ArgumentCaptor.forClass(LeadPatch.class);
        verify(leads).update(eq(ID), patch.capture());
        assertThat(patch.getValue().lastName().present()).isTrue();
        assertThat(patch.getValue().lastName().value()).isNull();
        assertThat(patch.getValue().source().value()).isEqualTo(LeadSource.REFERRAL);
        assertThat(patch.getValue().email().present()).as("left out").isFalse();
    }

    @Test
    void anIdThatIsNoUuidIsNotFound() throws Exception {
        mvc.perform(get("/api/v1/leads/{id}", "lead-1"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LEAD_NOT_FOUND"));
        mvc.perform(post("/api/v1/leads/{id}/followups/{f}/cancel", ID, "x"))
                .andExpect(jsonPath("$.code").value("FOLLOWUP_NOT_FOUND"));
    }

    @Test
    void theQueueIsALiteralPathAndDefaultsToDue() throws Exception {
        when(access.listScope(null, "ALL")).thenReturn(null);
        when(followUps.queue(any(), any(), any())).thenReturn(
                new FollowUpService.QueuePage(Page.empty(), List.of()));

        mvc.perform(get("/api/v1/leads/followups").param("branchId", "ALL"))
                .andExpect(status().isOk());

        verify(followUps).queue(eq(QueueDue.DUE), eq(null), any());
        verifyNoInteractions(leads);
    }

    @Test
    void convertPassesTheMemberModulesDuplicateThrough() throws Exception {
        UUID existing = UUID.randomUUID();
        when(conversion.convert(eq(ID), any())).thenThrow(new MemberRuleException(
                HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS", "Duplicate ID",
                "A member with this ID number already exists.",
                Map.of("existingMemberId", existing, "existingMemberNumber", "MEM-000007")));

        mvc.perform(post("/api/v1/leads/{id}/convert", ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Nimali\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ID_NUMBER_ALREADY_EXISTS"))
                .andExpect(jsonPath("$.existingMemberId").value(existing.toString()))
                .andExpect(jsonPath("$.existingMemberNumber").value("MEM-000007"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("idNumber"));
    }

    @Test
    void convertKeepsTheMemberFieldPaths() throws Exception {
        when(conversion.convert(eq(ID), any())).thenThrow(new MemberValidationException(
                "VALIDATION_FAILED", "Some fields are invalid.", List.of(
                        new MemberValidationException.FieldProblem("emergencyContacts[0].phone",
                                "INVALID_PHONE"),
                        new MemberValidationException.FieldProblem("idNumber", "INVALID_NIC"))));

        mvc.perform(post("/api/v1/leads/{id}/convert", ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field")
                        .value(hasItem("emergencyContacts[0].phone")))
                .andExpect(jsonPath("$.fieldErrors[*].code").value(hasItem("INVALID_NIC")));
    }
}
