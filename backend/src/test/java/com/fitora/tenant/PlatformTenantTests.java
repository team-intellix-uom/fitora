package com.fitora.tenant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.tenant.api.PlanCode;
import com.fitora.tenant.api.TenantStatus;
import com.fitora.tenant.events.TenantRegisteredEvent;
import com.fitora.tenant.events.TenantStatusChangedEvent;

/**
 * {@code /api/v1/platform/tenants} against a real database. The whole class runs as Super Admin
 * through {@code fitora.dev.role}; single requests switch role with {@code X-Dev-Role}.
 */
@EnabledIf("com.fitora.tenant.TenantApiTestBase#databaseAvailable")
@TestPropertySource(properties = "fitora.dev.role=SUPER_ADMIN")
class PlatformTenantTests extends TenantApiTestBase {

    /** As the configured default caller (Super Admin). */
    private ResponseEntity<JsonNode> admin(HttpMethod method, String path, Object body) {
        return call(null, null, null, method, path, body);
    }

    private ResponseEntity<JsonNode> changeStatus(String id, String action, String reason) {
        return admin(HttpMethod.PATCH, TENANTS + "/" + id + "/status",
                reason == null ? Map.of("action", action) : Map.of("action", action,
                        "reason", reason));
    }

    @Test
    void registersATrialGymWithItsMainBranch() {
        Map<String, Object> body = registerBody();
        gym(body).put("slug", "  Iron-Temple ");
        owner(body).put("email", " Sunil@IronTemple.LK ");

        ResponseEntity<JsonNode> response = admin(HttpMethod.POST, TENANTS, body);

        assertThat(response.getStatusCode()).as("%s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        JsonNode tenant = response.getBody();
        String id = tenant.path("id").asText();
        assertThat(response.getHeaders().getLocation()).hasToString(TENANTS + "/" + id);
        assertThat(tenant.path("slug").asText()).isEqualTo("iron-temple");
        assertThat(tenant.path("ownerEmail").asText()).isEqualTo("sunil@irontemple.lk");
        assertThat(tenant.path("owner").path("fullName").asText()).isEqualTo("Sunil Silva");
        assertThat(tenant.path("plan").asText()).isEqualTo("STANDARD");
        assertThat(tenant.path("status").asText()).isEqualTo("TRIAL");
        assertThat(tenant.path("branchCount").asInt()).isEqualTo(1);
        assertThat(tenant.path("timezone").asText()).isEqualTo("Asia/Colombo");
        assertThat(tenant.path("statusReason").isNull()).isTrue();
        JsonNode subscription = tenant.path("subscription");
        assertThat(subscription.path("status").asText()).isEqualTo("TRIAL");
        assertThat(subscription.path("startedOn").asText()).isEqualTo(today().toString());
        assertThat(subscription.path("trialEndsOn").asText())
                .isEqualTo(today().plusDays(14).toString());
        assertThat(subscription.path("currentPeriodEndsOn").isNull()).isTrue();

        JsonNode branches = admin(HttpMethod.GET, TENANTS + "/" + id + "/branches", null)
                .getBody();
        assertThat(branches).hasSize(1);
        JsonNode main = branches.get(0);
        assertThat(main.path("name").asText()).isEqualTo("Main");
        assertThat(main.path("code").asText()).isEqualTo("MAIN");
        assertThat(main.path("address").asText()).isEqualTo("12 Galle Rd, Colombo 03");
        assertThat(main.path("phone").asText()).isEqualTo("+94771234567");
        assertThat(main.path("active").asBoolean()).isTrue();

        List<TenantRegisteredEvent> registered = events.of(TenantRegisteredEvent.class);
        assertThat(registered).hasSize(1);
        TenantRegisteredEvent event = registered.get(0);
        assertThat(event.tenantId()).hasToString(id);
        assertThat(event.mainBranchId()).hasToString(main.path("id").asText());
        assertThat(event.ownerEmail()).isEqualTo("sunil@irontemple.lk");
        assertThat(event.plan()).isEqualTo(PlanCode.STANDARD);
        assertThat(event.status()).isEqualTo(TenantStatus.TRIAL);
    }

    @Test
    void registersAnActiveGymWithoutTrial() {
        Map<String, Object> body = registerBody();
        body.put("startTrial", false);
        body.put("plan", "PREMIUM");
        JsonNode tenant = registered(body);
        assertThat(tenant.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(tenant.path("subscription").path("trialEndsOn").isNull()).isTrue();
        assertThat(tenant.path("subscription").path("currentPeriodEndsOn").asText())
                .isEqualTo(today().plusMonths(1).toString());
    }

    @Test
    void slugAndOwnerEmailAreUnique() {
        Map<String, Object> first = registerBody();
        registered(first);

        Map<String, Object> sameSlug = registerBody();
        gym(sameSlug).put("slug", ((String) gym(first).get("slug")).toUpperCase());
        JsonNode problem = assertProblem(admin(HttpMethod.POST, TENANTS, sameSlug),
                HttpStatus.CONFLICT, "TENANT_SLUG_TAKEN");
        assertThat(fieldErrors(problem)).containsExactly("gym.slug:TENANT_SLUG_TAKEN");

        Map<String, Object> sameEmail = registerBody();
        owner(sameEmail).put("email", ((String) owner(first).get("email")).toUpperCase());
        problem = assertProblem(admin(HttpMethod.POST, TENANTS, sameEmail),
                HttpStatus.CONFLICT, "OWNER_EMAIL_TAKEN");
        assertThat(fieldErrors(problem)).containsExactly("owner.email:OWNER_EMAIL_TAKEN");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM tenant", Integer.class)).isOne();
        assertThat(events.of(TenantRegisteredEvent.class)).hasSize(1);
    }

    @Test
    void rejectsInvalidRegistrations() {
        Map<String, Object> body = registerBody();
        gym(body).put("slug", "ab");
        gym(body).put("contactPhone", "0771234567");
        owner(body).put("email", "not-an-email");
        body.remove("plan");
        JsonNode problem = assertProblem(admin(HttpMethod.POST, TENANTS, body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("gym.slug:TOO_SHORT",
                "gym.contactPhone:INVALID_PHONE", "owner.email:INVALID_EMAIL", "plan:REQUIRED");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tenant", Integer.class)).isZero();
    }

    @Test
    void listsFiltersAndPages() {
        Map<String, Object> zen = registerBody();
        gym(zen).put("name", "Zen Yoga");
        gym(zen).put("slug", "zen-yoga");
        zen.put("plan", "BASIC");
        String zenId = registered(zen).path("id").asText();

        Map<String, Object> atlas = registerBody();
        gym(atlas).put("name", "Atlas Fitness");
        gym(atlas).put("slug", "atlas-fitness");
        atlas.put("startTrial", false);
        String atlasId = registered(atlas).path("id").asText();

        Map<String, Object> core = registerBody();
        gym(core).put("name", "CoreZone");
        gym(core).put("slug", "corezone");
        owner(core).put("email", "ravindu@corezone.lk");
        String coreId = registered(core).path("id").asText();

        // Default: newest first.
        JsonNode all = admin(HttpMethod.GET, TENANTS, null).getBody();
        assertThat(values(all.path("content"), "id")).containsExactly(coreId, atlasId, zenId);
        assertThat(all.path("totalElements").asInt()).isEqualTo(3);
        assertThat(all.path("content").get(0).path("branchCount").asInt()).isEqualTo(1);

        JsonNode byName = admin(HttpMethod.GET, TENANTS + "?sort=name,asc", null).getBody();
        assertThat(values(byName.path("content"), "name"))
                .containsExactly("Atlas Fitness", "CoreZone", "Zen Yoga");

        JsonNode page = admin(HttpMethod.GET, TENANTS + "?size=2&page=1&sort=name,asc", null)
                .getBody();
        assertThat(values(page.path("content"), "name")).containsExactly("Zen Yoga");
        assertThat(page.path("totalPages").asInt()).isEqualTo(2);
        assertThat(page.path("page").asInt()).isEqualTo(1);

        assertThat(values(admin(HttpMethod.GET, TENANTS + "?status=ACTIVE", null).getBody()
                .path("content"), "id")).containsExactly(atlasId);
        assertThat(values(admin(HttpMethod.GET, TENANTS + "?plan=BASIC", null).getBody()
                .path("content"), "id")).containsExactly(zenId);
        // search: name, slug or owner email, any case
        assertThat(values(admin(HttpMethod.GET, TENANTS + "?search=YOGA", null).getBody()
                .path("content"), "id")).containsExactly(zenId);
        assertThat(values(admin(HttpMethod.GET, TENANTS + "?search=ravindu%40", null).getBody()
                .path("content"), "id")).containsExactly(coreId);
        assertThat(values(admin(HttpMethod.GET, TENANTS + "?search=%25", null).getBody()
                .path("content"), "id")).as("% is literal").isEmpty();

        assertProblem(admin(HttpMethod.GET, TENANTS + "?size=101", null),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertProblem(admin(HttpMethod.GET, TENANTS + "?sort=ownerEmail,asc", null),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
    }

    @Test
    void detailAndBranchesOfAnUnknownGymAre404() {
        String unknown = UUID.randomUUID().toString();
        assertProblem(admin(HttpMethod.GET, TENANTS + "/" + unknown, null),
                HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
        assertProblem(admin(HttpMethod.GET, TENANTS + "/" + unknown + "/branches", null),
                HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
        assertProblem(changeStatus(unknown, "SUSPEND", "x"),
                HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
        assertProblem(admin(HttpMethod.GET, TENANTS + "/nope", null),
                HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
    }

    @Test
    void detailMatchesWhatRegisterReturned() {
        JsonNode created = registered(registerBody());
        JsonNode detail = admin(HttpMethod.GET, TENANTS + "/" + created.path("id").asText(), null)
                .getBody();
        assertThat(detail).isEqualTo(created);
    }

    @Test
    void changesStatusFollowingTheTable() {
        String id = registered(registerBody()).path("id").asText();

        JsonNode problem = assertProblem(changeStatus(id, "SUSPEND", "   "),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("reason:REQUIRED");

        JsonNode suspended = changeStatus(id, "SUSPEND", " Unpaid invoice INV-000123 ").getBody();
        assertThat(suspended.path("status").asText()).isEqualTo("SUSPENDED");
        assertThat(suspended.path("subscription").path("status").asText()).isEqualTo("SUSPENDED");
        assertThat(suspended.path("statusReason").asText()).isEqualTo("Unpaid invoice INV-000123");
        assertThat(suspended.path("subscription").path("trialEndsOn").isNull()).isTrue();

        assertProblem(changeStatus(id, "SUSPEND", "again"),
                HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_STATUS_TRANSITION");

        JsonNode active = changeStatus(id, "ACTIVATE", "Invoice paid").getBody();
        assertThat(active.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(active.path("subscription").path("currentPeriodEndsOn").asText())
                .isEqualTo(today().plusMonths(1).toString());
        assertThat(active.path("statusReason").asText()).isEqualTo("Invoice paid");
        assertThat(active.path("statusChangedAt").asText())
                .isGreaterThanOrEqualTo(suspended.path("statusChangedAt").asText());

        assertProblem(changeStatus(id, "ACTIVATE", "again"),
                HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_STATUS_TRANSITION");

        JsonNode cancelled = changeStatus(id, "CANCEL", "Gym closed").getBody();
        assertThat(cancelled.path("status").asText()).isEqualTo("CANCELLED");
        assertThat(cancelled.path("statusReason").asText()).isEqualTo("Gym closed");
        for (String action : List.of("ACTIVATE", "SUSPEND", "CANCEL")) {
            assertProblem(changeStatus(id, action, "x"),
                    HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_STATUS_TRANSITION");
        }

        List<TenantStatusChangedEvent> changes = events.of(TenantStatusChangedEvent.class);
        assertThat(changes).extracting(TenantStatusChangedEvent::status).containsExactly(
                TenantStatus.SUSPENDED, TenantStatus.ACTIVE, TenantStatus.CANCELLED);
        assertThat(changes.get(0).previousStatus()).isEqualTo(TenantStatus.TRIAL);
        assertThat(changes.get(0).reason()).isEqualTo("Unpaid invoice INV-000123");
        assertThat(changes.get(1).reason()).isEqualTo("Invoice paid");
    }

    @Test
    void everyActionNeedsAReason() {
        String id = registered(registerBody()).path("id").asText();
        for (String action : List.of("ACTIVATE", "SUSPEND", "CANCEL")) {
            for (String reason : java.util.Arrays.asList(null, "", "   ")) {
                JsonNode problem = assertProblem(changeStatus(id, action, reason),
                        HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
                assertThat(fieldErrors(problem)).as("%s %s", action, reason)
                        .containsExactly("reason:REQUIRED");
            }
        }
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()
                .path("status").asText()).isEqualTo("TRIAL");
        assertThat(history(id)).as("rejected changes leave no rows").hasSize(1);
    }

    @Test
    void recordsARowPerChangeNewestFirst() {
        String id = registered(registerBody()).path("id").asText();
        String other = registered(registerBody()).path("id").asText();
        changeStatus(id, "SUSPEND", "Unpaid invoice");
        changeStatus(id, "ACTIVATE", " Invoice paid ");
        assertProblem(changeStatus(id, "ACTIVATE", "twice"),
                HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_STATUS_TRANSITION");
        changeStatus(id, "CANCEL", "Gym closed");

        JsonNode rows = history(id);
        assertThat(rows).hasSize(4);
        List<String> summary = new java.util.ArrayList<>();
        rows.forEach(row -> summary.add(row.path("action").asText() + ":"
                + row.path("fromStatus").asText(null) + ">" + row.path("toStatus").asText()
                + ":" + row.path("reason").asText(null)));
        assertThat(summary).containsExactly(
                "CANCEL:ACTIVE>CANCELLED:Gym closed",
                "ACTIVATE:SUSPENDED>ACTIVE:Invoice paid",
                "SUSPEND:TRIAL>SUSPENDED:Unpaid invoice",
                "REGISTER:null>TRIAL:null");
        for (JsonNode row : rows) {
            assertThat(row.path("id").asText()).isNotBlank();
            assertThat(row.path("changedBy").isNull()).as("until auth").isTrue();
            assertThat(row.path("changedAt").asText()).isNotBlank();
        }
        assertThat(rows.get(0).path("changedAt").asText()).isEqualTo(
                admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()
                        .path("statusChangedAt").asText());

        assertThat(history(other)).as("only its own gym's rows").hasSize(1);
        Integer ownRows = jdbc.queryForObject("select count(*) from tenant_status_history"
                + " where tenant_id = ?::uuid", Integer.class, id);
        assertThat(ownRows).as("saved with the gym's tenant_id").isEqualTo(4);
    }

    @Test
    void historyOfAnUnknownGymIs404() {
        assertProblem(admin(HttpMethod.GET, TENANTS + "/" + UUID.randomUUID() + "/status-history",
                null), HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
    }

    @Test
    void historyIsForSuperAdminsOnly() {
        String id = registered(registerBody()).path("id").asText();
        for (String role : List.of("OWNER", "RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER")) {
            assertProblem(call(role, null, null, HttpMethod.GET,
                    TENANTS + "/" + id + "/status-history", null),
                    HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
    }

    @Test
    void currencyDefaultsToLkrAndCanBeChosen() {
        JsonNode lkr = registered(registerBody());
        assertThat(lkr.path("currency").asText()).isEqualTo("LKR");

        Map<String, Object> body = registerBody();
        body.put("currency", "USD");
        JsonNode usd = registered(body);
        assertThat(usd.path("currency").asText()).isEqualTo("USD");
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + usd.path("id").asText(), null).getBody()
                .path("currency").asText()).isEqualTo("USD");
        assertThat(admin(HttpMethod.GET, TENANTS + "?search=" + gym(body).get("slug"), null)
                .getBody().path("content").get(0).path("currency").asText()).isEqualTo("USD");
        assertThat(jdbc.queryForObject("select currency from tenant where id = ?::uuid",
                String.class, usd.path("id").asText())).isEqualTo("USD");

        Map<String, Object> explicitNull = registerBody();
        explicitNull.put("currency", null);
        assertThat(registered(explicitNull).path("currency").asText()).isEqualTo("LKR");
    }

    @Test
    void rejectsAnUnknownCurrency() {
        Map<String, Object> body = registerBody();
        body.put("currency", "JPY");
        JsonNode problem = assertProblem(admin(HttpMethod.POST, TENANTS, body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("currency:INVALID_FORMAT");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tenant", Integer.class)).isZero();
    }

    @Test
    void theDatabaseOnlyAcceptsListedCurrencies() {
        String id = registered(registerBody()).path("id").asText();
        assertThatThrownBy(() -> jdbc.update(
                "update tenant set currency = 'JPY' where id = ?::uuid", id))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void changesThePlanAndRecordsIt() {
        JsonNode created = registered(registerBody());
        String id = created.path("id").asText();
        changeStatus(id, "SUSPEND", "Unpaid invoice");

        ResponseEntity<JsonNode> response = changePlan(id, "PREMIUM", "  Owner wants more  ");
        assertThat(response.getStatusCode()).as("%s", response.getBody()).isEqualTo(HttpStatus.OK);
        JsonNode changed = response.getBody();
        assertThat(changed.path("plan").asText()).isEqualTo("PREMIUM");
        assertThat(changed.path("subscription").path("plan").asText()).isEqualTo("PREMIUM");
        assertThat(changed.path("status").asText()).as("status kept").isEqualTo("SUSPENDED");
        assertThat(changed.path("statusReason").asText()).as("status reason kept")
                .isEqualTo("Unpaid invoice");
        assertThat(changed.path("subscription").path("startedOn"))
                .isEqualTo(created.path("subscription").path("startedOn"));
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()).isEqualTo(changed);

        JsonNode latest = history(id).get(0);
        assertThat(latest.path("action").asText()).isEqualTo("CHANGE_PLAN");
        assertThat(latest.path("fromPlan").asText()).isEqualTo("STANDARD");
        assertThat(latest.path("toPlan").asText()).isEqualTo("PREMIUM");
        assertThat(latest.path("fromStatus").asText()).isEqualTo("SUSPENDED");
        assertThat(latest.path("toStatus").asText()).isEqualTo("SUSPENDED");
        assertThat(latest.path("reason").asText()).isEqualTo("Owner wants more");
        assertThat(history(id).get(1).path("fromPlan").isNull()).as("status rows have no plans")
                .isTrue();
        Integer ownRows = jdbc.queryForObject("select count(*) from tenant_status_history"
                + " where tenant_id = ?::uuid and action = 'CHANGE_PLAN'", Integer.class, id);
        assertThat(ownRows).as("saved with the gym's tenant_id").isOne();
        assertThat(events.of(TenantStatusChangedEvent.class)).as("not a status change")
                .hasSize(1);
    }

    @Test
    void theSamePlanAgainIsANoOp() {
        JsonNode created = registered(registerBody());
        String id = created.path("id").asText();

        ResponseEntity<JsonNode> response = changePlan(id, "STANDARD", "Just checking");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo(created);
        assertThat(history(id)).as("no row for a no-op").hasSize(1);
    }

    @Test
    void aCancelledGymKeepsItsPlan() {
        String id = registered(registerBody()).path("id").asText();
        changeStatus(id, "CANCEL", "Gym closed");

        assertProblem(changePlan(id, "PREMIUM", "Too late"),
                HttpStatus.UNPROCESSABLE_ENTITY, "TENANT_CANCELLED");
        assertProblem(changePlan(id, "STANDARD", "Same plan"),
                HttpStatus.UNPROCESSABLE_ENTITY, "TENANT_CANCELLED");
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()
                .path("plan").asText()).isEqualTo("STANDARD");
        assertThat(history(id)).hasSize(2);
    }

    @Test
    void rejectsInvalidPlanChanges() {
        String id = registered(registerBody()).path("id").asText();

        JsonNode problem = assertProblem(admin(HttpMethod.PATCH, TENANTS + "/" + id + "/plan",
                Map.of()), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("plan:REQUIRED",
                "reason:REQUIRED");
        problem = assertProblem(changePlan(id, "PREMIUM", "   "),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("reason:REQUIRED");
        problem = assertProblem(changePlan(id, "PREMIUM", "x".repeat(501)),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("reason:TOO_LONG");
        problem = assertProblem(changePlan(id, "GOLD", "x"),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("plan:INVALID_FORMAT");
        assertThat(changePlan(id, "PREMIUM", "x".repeat(500)).getStatusCode())
                .as("500 characters are allowed").isEqualTo(HttpStatus.OK);

        assertProblem(changePlan(UUID.randomUUID().toString(), "PREMIUM", "x"),
                HttpStatus.NOT_FOUND, "TENANT_NOT_FOUND");
        assertThat(history(id)).as("only the accepted change").hasSize(2);
    }

    @Test
    void onlySuperAdminsChangePlans() {
        String id = registered(registerBody()).path("id").asText();
        for (String role : List.of("OWNER", "RECEPTIONIST", "TRAINER", "FINANCE", "MEMBER")) {
            assertProblem(call(role, null, null, HttpMethod.PATCH, TENANTS + "/" + id + "/plan",
                    Map.of("plan", "PREMIUM", "reason", "x")), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()
                .path("plan").asText()).isEqualTo("STANDARD");
    }

    @Test
    void theDatabaseKeepsPlanRowsConsistent() {
        String id = registered(registerBody()).path("id").asText();
        assertThatThrownBy(() -> jdbc.update(
                "insert into tenant_status_history (tenant_id, action, from_status, to_status,"
                        + " from_plan, to_plan, reason, changed_at)"
                        + " values (?::uuid, 'CHANGE_PLAN', 'TRIAL', 'ACTIVE', 'BASIC',"
                        + " 'PREMIUM', 'x', now())", id))
                .as("a plan change keeps the status")
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(
                "insert into tenant_status_history (tenant_id, action, from_status, to_status,"
                        + " from_plan, to_plan, reason, changed_at)"
                        + " values (?::uuid, 'SUSPEND', 'TRIAL', 'SUSPENDED', 'BASIC',"
                        + " 'PREMIUM', 'x', now())", id))
                .as("only plan changes carry plans")
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private ResponseEntity<JsonNode> changePlan(String id, String plan, String reason) {
        return admin(HttpMethod.PATCH, TENANTS + "/" + id + "/plan",
                Map.of("plan", plan, "reason", reason));
    }

    private JsonNode history(String id) {
        ResponseEntity<JsonNode> response = admin(HttpMethod.GET,
                TENANTS + "/" + id + "/status-history", null);
        assertThat(response.getStatusCode()).as("%s", response.getBody()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    @Test
    void otherRolesAreForbidden() {
        String id = registered(registerBody()).path("id").asText();
        for (String role : List.of("OWNER", "RECEPTIONIST", "FINANCE", "MEMBER")) {
            assertProblem(call(role, null, null, HttpMethod.GET, TENANTS, null),
                    HttpStatus.FORBIDDEN, "FORBIDDEN");
            assertProblem(call(role, null, null, HttpMethod.POST, TENANTS, registerBody()),
                    HttpStatus.FORBIDDEN, "FORBIDDEN");
            assertProblem(call(role, null, null, HttpMethod.PATCH, TENANTS + "/" + id + "/status",
                    Map.of("action", "CANCEL", "reason", "x")), HttpStatus.FORBIDDEN, "FORBIDDEN");
        }
        assertThat(admin(HttpMethod.GET, TENANTS + "/" + id, null).getBody()
                .path("status").asText()).isEqualTo("TRIAL");
    }
}
