package com.fitora.common.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import com.fitora.crm.service.CrmRuleException;
import com.fitora.crm.service.CrmTime;
import com.fitora.crm.service.LeadAccess;
import com.fitora.crm.service.LeadConversionService;
import com.fitora.crm.service.LeadService;
import com.fitora.crm.support.DevCrmCaller;
import com.fitora.crm.web.LeadController;
import com.fitora.member.api.MemberRuleException;
import com.fitora.tenant.api.BranchApi;
import com.fitora.tenant.support.DevCurrentCaller;

/**
 * {@link GlobalExceptionHandler} next to {@code CrmProblemAdvice}: the CRM advice still renders the
 * CRM endpoints' own errors exactly as before; only what it doesn't handle reaches the global one.
 */
@WebMvcTest(LeadController.class)
@Import({DevCrmCaller.class, DevCurrentCaller.class, CrmAdvicePrecedenceTest.CrmWeb.class})
class CrmAdvicePrecedenceTest {

    private static final UUID ID = UUID.randomUUID();

    /** The CRM web helpers are package-private, so they are scanned in by name. */
    @TestConfiguration
    @ComponentScan(basePackages = "com.fitora.crm.web", useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.REGEX,
                    pattern = "com\\.fitora\\.crm\\.web\\.(RequestBodies|LeadResponses)"))
    static class CrmWeb {
        @Bean
        CrmTime crmTime() {
            return new CrmTime(Clock.fixed(Instant.parse("2026-12-21T10:00:00Z"), ZoneOffset.UTC),
                    ZoneId.of("Asia/Colombo"));
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    ApplicationContext context;

    @MockitoBean
    LeadService leads;

    @MockitoBean
    LeadConversionService conversion;

    @MockitoBean
    LeadAccess access;

    @MockitoBean
    BranchApi branches;

    @Test
    void replacesSpringBootsDefaultProblemHandler() {
        assertThat(context.getBeansOfType(ResponseEntityExceptionHandler.class).values())
                .singleElement().isInstanceOf(GlobalExceptionHandler.class);
    }

    @Test
    void crmRuleExceptionsKeepTheirCrmRendering() throws Exception {
        when(leads.get(ID)).thenThrow(CrmRuleException.leadNotFound());
        mvc.perform(get("/api/v1/leads/{id}", ID))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LEAD_NOT_FOUND"))
                .andExpect(jsonPath("$.title").value("Lead not found"))
                .andExpect(jsonPath("$.type").value("https://fitora.lk/problems/lead-not-found"));

        doThrow(CrmRuleException.leadConverted()).when(leads).get(ID);
        mvc.perform(get("/api/v1/leads/{id}", ID))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("LEAD_CONVERTED"));
    }

    @Test
    void aNonUuidIdIsStillLeadNotFound() throws Exception {
        mvc.perform(get("/api/v1/leads/not-a-uuid"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LEAD_NOT_FOUND"));
    }

    @Test
    void memberErrorsKeepTheCrmMapping() throws Exception {
        when(leads.get(ID)).thenThrow(new MemberRuleException(HttpStatus.CONFLICT,
                "ID_NUMBER_ALREADY_EXISTS", "Duplicate ID", "Taken.",
                Map.of("existingMemberNumber", "MEM-000001")));
        mvc.perform(get("/api/v1/leads/{id}", ID))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ID_NUMBER_ALREADY_EXISTS"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("idNumber"))
                .andExpect(jsonPath("$.existingMemberNumber").value("MEM-000001"));
    }

    @Test
    void anUnknownIntegrityViolationStillPropagatesAsBefore() {
        when(leads.get(any())).thenThrow(new DataIntegrityViolationException("dup",
                new ConstraintViolationException("dup", new SQLException(), "some_other_index")));
        assertThatThrownBy(() -> mvc.perform(get("/api/v1/leads/{id}", ID)))
                .as("rethrown by CrmProblemAdvice, not turned into a 500 by the global handler")
                .hasCauseInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void whatCrmDoesNotHandleReachesTheGlobalHandler() throws Exception {
        when(leads.get(ID)).thenThrow(new IllegalStateException("database is down"));
        mvc.perform(get("/api/v1/leads/{id}", ID))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.detail").value("Something went wrong."));
    }
}
