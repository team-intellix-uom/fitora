package com.fitora.tenant.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItems;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fitora.tenant.api.CurrencyCode;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.domain.Tenant;
import com.fitora.tenant.domain.TenantOwner;
import com.fitora.tenant.domain.TenantStatusAction;
import com.fitora.tenant.service.NewTenant;
import com.fitora.tenant.service.PlatformTenantService;
import com.fitora.tenant.support.DevCurrentCaller;

/** {@code /api/v1/platform/tenants} request handling, without a database. */
@WebMvcTest(PlatformTenantController.class)
@Import({DevCurrentCaller.class, RequestValidator.class})
class PlatformTenantControllerWebTest {

    private static final String TENANTS = "/api/v1/platform/tenants";
    private static final UUID ID = UUID.randomUUID();

    @Autowired
    MockMvc mvc;

    @MockitoBean
    PlatformTenantService service;

    private static MockHttpServletRequestBuilder asAdmin(MockHttpServletRequestBuilder request) {
        return request.header(DevCurrentCaller.ROLE_HEADER, "SUPER_ADMIN");
    }

    private static Tenant tenant() {
        return Tenant.register(ID, "Iron Temple", "iron-temple", "+94771234567",
                "12 Galle Rd, Colombo 03", "Asia/Colombo", PlanCode.STANDARD, CurrencyCode.LKR,
                true,
                new TenantOwner("Sunil Silva", "sunil@irontemple.lk", "+94771234568"),
                Instant.parse("2026-12-08T04:00:00Z"), LocalDate.of(2026, 12, 8));
    }

    private static final String VALID_BODY = """
            {"gym": {"name": " Iron Temple ", "slug": "Iron-Temple", "contactPhone": "+94771234567",
                     "address": "12 Galle Rd, Colombo 03"},
             "owner": {"fullName": "Sunil Silva", "email": "Sunil@IronTemple.lk",
                       "phone": "+94771234568"},
             "plan": "STANDARD", "startTrial": true}
            """;

    @Test
    void onlySuperAdmins() throws Exception {
        // Checked before the body: an owner gets 403, not field errors.
        mvc.perform(post(TENANTS).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get(TENANTS)).andExpect(status().isForbidden());
        mvc.perform(get(TENANTS + "/{id}", ID).header(DevCurrentCaller.ROLE_HEADER, "MEMBER"))
                .andExpect(status().isForbidden());
        mvc.perform(patch(TENANTS + "/{id}/status", ID).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"SUSPEND\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get(TENANTS + "/{id}/status-history", ID)
                        .header(DevCurrentCaller.ROLE_HEADER, "RECEPTIONIST"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(service);
    }

    @Test
    void registersNormalisedAndAnswers201() throws Exception {
        when(service.register(any())).thenReturn(tenant());
        when(service.branchCount(ID)).thenReturn(1L);

        mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", TENANTS + "/" + ID))
                .andExpect(jsonPath("$.status").value("TRIAL"))
                .andExpect(jsonPath("$.branchCount").value(1))
                .andExpect(jsonPath("$.currency").value("LKR"))
                .andExpect(jsonPath("$.owner.email").value("sunil@irontemple.lk"))
                .andExpect(jsonPath("$.subscription.trialEndsOn").value("2026-12-22"))
                .andExpect(jsonPath("$.subscription.currentPeriodEndsOn").isEmpty());

        ArgumentCaptor<NewTenant> captor = ArgumentCaptor.forClass(NewTenant.class);
        verify(service).register(captor.capture());
        assertThat(captor.getValue()).isEqualTo(new NewTenant("Iron Temple", "iron-temple",
                "+94771234567", "12 Galle Rd, Colombo 03", "Sunil Silva", "sunil@irontemple.lk",
                "+94771234568", PlanCode.STANDARD, true, CurrencyCode.LKR));
    }

    @Test
    void passesTheChosenCurrencyAndRejectsUnknownOnes() throws Exception {
        when(service.register(any())).thenReturn(tenant());
        mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY.replace("\"startTrial\": true",
                                "\"startTrial\": true, \"currency\": \"USD\"")))
                .andExpect(status().isCreated());
        ArgumentCaptor<NewTenant> captor = ArgumentCaptor.forClass(NewTenant.class);
        verify(service).register(captor.capture());
        assertThat(captor.getValue().currency()).isEqualTo(CurrencyCode.USD);

        for (String bad : List.of("\"JPY\"", "\"usd\"", "\"\"", "42")) {
            mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON)
                            .content(VALID_BODY.replace("\"startTrial\": true",
                                    "\"startTrial\": true, \"currency\": " + bad)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("currency"))
                    .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        }
    }

    @Test
    void planChangeIsForSuperAdminsBeforeTheBodyIsChecked() throws Exception {
        for (String role : List.of("OWNER", "RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER")) {
            mvc.perform(patch(TENANTS + "/{id}/plan", ID).header(DevCurrentCaller.ROLE_HEADER, role)
                            .contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
        verifyNoInteractions(service);
    }

    @Test
    void checksThePlanBody() throws Exception {
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItems("plan", "reason")))
                .andExpect(jsonPath("$.fieldErrors[*].code", hasItems("REQUIRED")));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\":\"PREMIUM\",\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("reason"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\":\"PREMIUM\",\"reason\":\"" + "x".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("reason"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LONG"));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\":\"GOLD\",\"reason\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("plan"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(asAdmin(patch(TENANTS + "/not-a-uuid/plan"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\":\"PREMIUM\",\"reason\":\"x\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TENANT_NOT_FOUND"));
        verifyNoInteractions(service);

        when(service.changePlan(ID, PlanCode.PREMIUM, "More branches")).thenReturn(tenant());
        when(service.branchCount(ID)).thenReturn(1L);
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/plan", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\":\"PREMIUM\",\"reason\":\"  More branches \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ID.toString()))
                .andExpect(jsonPath("$.currency").value("LKR"));
        verify(service).changePlan(ID, PlanCode.PREMIUM, "More branches");
    }

    @Test
    void reportsEveryInvalidField() throws Exception {
        String body = """
                {"gym": {"name": "I", "slug": "iron_temple", "contactPhone": "0771234567",
                         "address": "12"},
                 "owner": {"fullName": "", "email": "nope", "phone": "+94771234568"},
                 "startTrial": true}
                """;
        mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].code", hasItems(
                        "TOO_SHORT", "INVALID_SLUG", "INVALID_PHONE", "REQUIRED",
                        "INVALID_EMAIL")))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItems(
                        "gym.name", "gym.slug", "gym.contactPhone", "gym.address",
                        "owner.fullName", "owner.email", "plan")));
        verifyNoInteractions(service);
    }

    @Test
    void reportsMissingSectionsAndUnknownEnums() throws Exception {
        mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field",
                        hasItems("gym", "owner", "plan", "startTrial")));
        mvc.perform(asAdmin(post(TENANTS)).contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_BODY.replace("STANDARD", "GOLD")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("plan"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        verifyNoInteractions(service);
    }

    @Test
    void listPassesFiltersPagingAndSort() throws Exception {
        Page<Tenant> page = new PageImpl<>(List.of(tenant()), Pageable.ofSize(5), 6);
        when(service.list(any(), any(), any(), any())).thenReturn(page);
        when(service.branchCounts(List.of(ID))).thenReturn(Map.of(ID, 2L));

        mvc.perform(asAdmin(get(TENANTS)).param("status", "TRIAL").param("plan", "STANDARD")
                        .param("search", "iron").param("page", "0").param("size", "5")
                        .param("sort", "name,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].slug").value("iron-temple"))
                .andExpect(jsonPath("$.content[0].ownerEmail").value("sunil@irontemple.lk"))
                .andExpect(jsonPath("$.content[0].branchCount").value(2))
                .andExpect(jsonPath("$.totalElements").value(6))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.size").value(5));

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(service).list(eq(TenantStatus.TRIAL), eq(PlanCode.STANDARD), eq("iron"),
                pageable.capture());
        Sort.Order byName = pageable.getValue().getSort().getOrderFor("name");
        assertThat(byName).isNotNull();
        assertThat(byName.isAscending()).isTrue();
        assertThat(byName.isIgnoreCase()).isTrue();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(5);
    }

    @Test
    void listDefaultsToNewestFirst() throws Exception {
        when(service.list(any(), any(), any(), any())).thenReturn(Page.empty());
        mvc.perform(asAdmin(get(TENANTS))).andExpect(status().isOk());
        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(service).list(eq(null), eq(null), eq(null), pageable.capture());
        assertThat(pageable.getValue().getSort().getOrderFor("createdAt").isDescending()).isTrue();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(20);
    }

    @Test
    void rejectsBadListParameters() throws Exception {
        mvc.perform(asAdmin(get(TENANTS)).param("size", "101").param("page", "-1")
                        .param("sort", "ownerEmail,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItems("size", "page", "sort")))
                .andExpect(jsonPath("$.fieldErrors[*].code",
                        hasItems("OUT_OF_RANGE", "INVALID_SORT")));
        mvc.perform(asAdmin(get(TENANTS)).param("sort", "name,sideways"))
                .andExpect(status().isBadRequest());
        mvc.perform(asAdmin(get(TENANTS)).param("status", "PAUSED"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("status"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        verifyNoInteractions(service);
    }

    @Test
    void anIdThatIsNotAUuidIsAMissingGym() throws Exception {
        mvc.perform(asAdmin(get(TENANTS + "/not-a-uuid")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TENANT_NOT_FOUND"));
    }

    @Test
    void checksTheStatusBody() throws Exception {
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/status", ID))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("action"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/status", ID))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"PAUSE\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/status", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"SUSPEND\",\"reason\":\"" + "x".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("reason"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LONG"));
        verifyNoInteractions(service);

        when(service.changeStatus(ID, TenantStatusAction.SUSPEND, "Unpaid")).thenReturn(tenant());
        mvc.perform(asAdmin(patch(TENANTS + "/{id}/status", ID))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"SUSPEND\",\"reason\":\"  Unpaid  \"}"))
                .andExpect(status().isOk());
        verify(service).changeStatus(ID, TenantStatusAction.SUSPEND, "Unpaid");
    }
}
