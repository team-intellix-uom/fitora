package com.fitora.common.web;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.SQLException;
import java.util.UUID;

import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.fitora.tenant.service.BranchService;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.support.DevCurrentCaller;
import com.fitora.tenant.web.BranchController;

/**
 * {@link GlobalExceptionHandler} next to {@code TenantProblemAdvice}: the tenant advice still
 * renders the tenant endpoints' own errors exactly as before.
 */
@WebMvcTest(BranchController.class)
@Import({DevCurrentCaller.class, TenantAdvicePrecedenceTest.TenantWeb.class})
class TenantAdvicePrecedenceTest {

    private static final UUID ID = UUID.randomUUID();

    /** {@code RequestValidator} is package-private, so it is scanned in by name. */
    @TestConfiguration
    @ComponentScan(basePackages = "com.fitora.tenant.web", useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.REGEX,
                    pattern = "com\\.fitora\\.tenant\\.web\\.RequestValidator"))
    static class TenantWeb {
    }

    @Autowired
    MockMvc mvc;

    @MockitoBean
    BranchService service;

    private ResultActions update(String id) throws Exception {
        return mvc.perform(patch("/api/v1/branches/{id}", id)
                .contentType(MediaType.APPLICATION_JSON).content("{}"));
    }

    @Test
    void tenantRuleExceptionsKeepTheirTenantRendering() throws Exception {
        when(service.update(eq(ID), any())).thenThrow(TenantRuleException.branchNotFound());
        update(ID.toString())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BRANCH_NOT_FOUND"))
                .andExpect(jsonPath("$.type").value("https://fitora.lk/problems/branch-not-found"));
    }

    @Test
    void aNonUuidIdIsStillBranchNotFound() throws Exception {
        update("not-a-uuid")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BRANCH_NOT_FOUND"));
    }

    @Test
    void aKnownUniqueClashIsStillAFieldConflict() throws Exception {
        when(service.update(eq(ID), any())).thenThrow(new DataIntegrityViolationException("dup",
                new ConstraintViolationException("dup", new SQLException(),
                        "uq_branch_tenant_code")));
        update(ID.toString())
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BRANCH_CODE_TAKEN"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("code"));
    }

    @Test
    void anUnknownIntegrityViolationStillPropagatesAsBefore() {
        when(service.update(eq(ID), any())).thenThrow(new DataIntegrityViolationException("dup",
                new ConstraintViolationException("dup", new SQLException(), "some_other")));
        assertThatThrownBy(() -> update(ID.toString()))
                .as("rethrown by TenantProblemAdvice, not turned into a 500 by the global handler")
                .hasCauseInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void whatTenantDoesNotHandleReachesTheGlobalHandler() throws Exception {
        when(service.update(eq(ID), any())).thenThrow(new IllegalStateException("disk full"));
        update(ID.toString())
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.detail").value("Something went wrong."));
    }
}
