package com.fitora.tenant.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.fitora.common.api.TenantContext;
import com.fitora.tenant.domain.Branch;
import com.fitora.tenant.service.BranchPatch;
import com.fitora.tenant.service.BranchService;
import com.fitora.tenant.service.TenantRuleException;
import com.fitora.tenant.support.DevCurrentCaller;

/** {@code /api/v1/branches} request handling, without a database. */
@WebMvcTest(BranchController.class)
@Import({DevCurrentCaller.class, RequestValidator.class})
class BranchControllerWebTest {

    private static final UUID DEV_TENANT = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
    private static final UUID DEV_BRANCH = UUID.fromString("00000000-0000-0000-0000-0000000000b1");
    private static final UUID ID = UUID.randomUUID();
    private static final String ROLE = DevCurrentCaller.ROLE_HEADER;

    @Autowired
    MockMvc mvc;

    @MockitoBean
    BranchService service;

    private static Branch branch() {
        return new Branch(ID, DEV_TENANT, "Colombo", "CMB", "10 Galle Rd", "+94112000000",
                "desk@atlas.lk", "Asia/Colombo", Instant.parse("2026-12-08T04:00:00Z"));
    }

    private BranchPatch patched(String json) throws Exception {
        when(service.update(eq(ID), any())).thenReturn(branch());
        mvc.perform(patch("/api/v1/branches/{id}", ID)
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isOk());
        ArgumentCaptor<BranchPatch> captor = ArgumentCaptor.forClass(BranchPatch.class);
        verify(service).update(eq(ID), captor.capture());
        return captor.getValue();
    }

    @Test
    void patchLeavesOmittedFieldsAbsent() throws Exception {
        BranchPatch patch = patched("{\"name\":\"Colombo 3\"}");
        assertThat(patch.name().present()).isTrue();
        assertThat(patch.name().value()).isEqualTo("Colombo 3");
        assertThat(patch.email().present()).as("email omitted").isFalse();
        assertThat(patch.active().present()).isFalse();
    }

    @Test
    void patchPassesExplicitNullEmailAsClear() throws Exception {
        BranchPatch patch = patched("{\"email\":null,\"active\":false}");
        assertThat(patch.email().present()).isTrue();
        assertThat(patch.email().value()).isNull();
        assertThat(patch.active().value()).isFalse();
        assertThat(patch.name().present()).isFalse();
    }

    @Test
    void returnsTheBranch() throws Exception {
        when(service.update(eq(ID), any())).thenReturn(branch());
        mvc.perform(patch("/api/v1/branches/{id}", ID)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.code").value("CMB"))
                .andExpect(jsonPath("$.email").value("desk@atlas.lk"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.createdAt").value("2026-12-08T04:00:00Z"));
    }

    @Test
    void rejectsWrongTypes() throws Exception {
        mvc.perform(patch("/api/v1/branches/{id}", ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":42,\"active\":\"yes\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field",
                        containsInAnyOrder("name", "active")))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        verifyNoInteractions(service);
    }

    @Test
    void rejectsABodyThatIsNotAnObject() throws Exception {
        mvc.perform(post("/api/v1/branches").contentType(MediaType.APPLICATION_JSON).content("[]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(post("/api/v1/branches").contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(service);
    }

    @Test
    void createIgnoresActiveAndAnswers201WithLocation() throws Exception {
        when(service.create(any())).thenReturn(branch());
        mvc.perform(post("/api/v1/branches").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Colombo\",\"active\":false}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/branches/" + ID));
        ArgumentCaptor<BranchPatch> captor = ArgumentCaptor.forClass(BranchPatch.class);
        verify(service).create(captor.capture());
        assertThat(captor.getValue().active().present()).isFalse();
    }

    @Test
    void onlyOwnersWrite() throws Exception {
        for (String role : List.of("RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER", "SUPER_ADMIN")) {
            mvc.perform(post("/api/v1/branches").header(ROLE, role)
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(patch("/api/v1/branches/{id}", ID).header(ROLE, role)
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(service);
    }

    @Test
    void staffListTheirOwnBranchesAndOwnersAll() throws Exception {
        UUID other = UUID.randomUUID();
        when(service.listVisible(any())).thenReturn(List.of());

        mvc.perform(get("/api/v1/branches")).andExpect(status().isOk());
        verify(service).listVisible(List.of());

        mvc.perform(get("/api/v1/branches").header(ROLE, "RECEPTIONIST"))
                .andExpect(status().isOk());
        verify(service).listVisible(List.of(DEV_BRANCH));

        mvc.perform(get("/api/v1/branches").header(ROLE, "finance")
                        .header(DevCurrentCaller.BRANCHES_HEADER, other + ", not-a-uuid"))
                .andExpect(status().isOk());
        verify(service).listVisible(List.of(other));
    }

    @Test
    void membersAndSuperAdminsCannotList() throws Exception {
        mvc.perform(get("/api/v1/branches").header(ROLE, "MEMBER"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/branches").header(ROLE, "SUPER_ADMIN"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void bindsTheCallersTenantForTheRequestOnly() throws Exception {
        UUID tenant = UUID.randomUUID();
        AtomicReference<UUID> seen = new AtomicReference<>();
        when(service.listVisible(any())).thenAnswer(invocation -> {
            seen.set(TenantContext.requireTenantId());
            return List.of();
        });

        mvc.perform(get("/api/v1/branches")).andExpect(status().isOk());
        assertThat(seen.get()).isEqualTo(DEV_TENANT);

        mvc.perform(get("/api/v1/branches").header(DevCurrentCaller.TENANT_HEADER, tenant))
                .andExpect(status().isOk());
        assertThat(seen.get()).isEqualTo(tenant);
        assertThat(TenantContext.currentTenantId()).isEmpty();
    }

    @Test
    void anIdThatIsNotAUuidIsAMissingBranch() throws Exception {
        mvc.perform(patch("/api/v1/branches/not-a-uuid")
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("BRANCH_NOT_FOUND"));
    }

    @Test
    void rendersServiceErrorsAsProblems() throws Exception {
        when(service.update(eq(ID), any())).thenThrow(TenantRuleException.rule(
                "LAST_ACTIVE_BRANCH", "Last active branch", "A gym needs one."));
        mvc.perform(patch("/api/v1/branches/{id}", ID)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("LAST_ACTIVE_BRANCH"))
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.instance").value("/api/v1/branches/" + ID))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());

        when(service.create(any())).thenThrow(TenantRuleException.conflict(
                "BRANCH_CODE_TAKEN", "Branch code taken", "Taken.", "code"));
        mvc.perform(post("/api/v1/branches").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("code"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("BRANCH_CODE_TAKEN"))
                .andExpect(jsonPath("$.fieldErrors[0].message").isNotEmpty());
    }
}
