package com.fitora.crm;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.TenantContext;
import com.fitora.crm.service.CrmDashboardMetrics;
import com.fitora.member.events.MemberCreatedEvent;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;

/**
 * {@code POST /leads/{id}/convert} and the {@code MemberCreatedEvent} listener
 * (docs/api/crm.md#conversion-to-member): member and CONVERTED lead commit together.
 */
@EnabledIf("com.fitora.crm.CrmApiTestBase#databaseAvailable")
class LeadConversionTests extends CrmApiTestBase {

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    TransactionTemplate transactions;

    @Autowired
    CrmDashboardMetrics metrics;

    private ResponseEntity<JsonNode> convert(String leadId, Map<String, Object> body) {
        return call(reception(), HttpMethod.POST, LEADS + "/" + leadId + "/convert", body);
    }

    private JsonNode lead(String id) {
        return ok(call(owner(), HttpMethod.GET, LEADS + "/" + id, null));
    }

    @Test
    void convertsTheLeadIntoAMember() {
        Map<String, Object> body = leadBody();
        body.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", inMinutes(60)));
        String id = created(reception(), body).path("id").asText();

        JsonNode result = ok(convert(id, convertBody("199612345678")));

        JsonNode member = result.path("member");
        assertThat(member.path("memberNumber").asText()).startsWith("MEM-");
        assertThat(member.path("fullName").asText()).isEqualTo("Nimali Perera");
        JsonNode lead = result.path("lead");
        assertThat(lead.path("status").asText()).isEqualTo("CONVERTED");
        assertThat(lead.path("convertedMember").path("id").asText())
                .isEqualTo(member.path("id").asText());
        assertThat(lead.path("convertedMember").path("memberNumber").asText())
                .isEqualTo(member.path("memberNumber").asText());
        assertThat(lead.path("convertedAt").isNull()).isFalse();
        assertThat(lead.path("nextFollowUpAt").isNull()).isTrue();

        assertThat(members.created()).singleElement().satisfies(command -> {
            assertThat(command.leadId()).hasToString(id);
            assertThat(command.homeBranchId()).as("the lead's branch").isEqualTo(COLOMBO);
        });
        JsonNode followUps = ok(call(reception(), HttpMethod.GET, LEADS + "/" + id + "/followups",
                null));
        assertThat(values(followUps, "status")).containsExactly("CANCELLED");
    }

    @Test
    void aConvertedLeadIsReadOnly() {
        String id = createdId(reception());
        ok(convert(id, convertBody("199612345678")));

        assertProblem(convert(id, convertBody("199612345679")), HttpStatus.UNPROCESSABLE_ENTITY,
                "LEAD_ALREADY_CONVERTED");
        assertProblem(call(reception(), HttpMethod.PATCH, LEADS + "/" + id,
                Map.of("interest", "PT")), HttpStatus.UNPROCESSABLE_ENTITY, "LEAD_CONVERTED");
        assertProblem(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "NEW")), HttpStatus.UNPROCESSABLE_ENTITY, "LEAD_CONVERTED");
        assertProblem(call(owner(), HttpMethod.DELETE, LEADS + "/" + id, null),
                HttpStatus.UNPROCESSABLE_ENTITY, "LEAD_CONVERTED");
        assertProblem(call(reception(), HttpMethod.POST, LEADS + "/" + id + "/followups",
                Map.of("action", "LOG", "channel", "CALL", "outcome", "REACHED")),
                HttpStatus.UNPROCESSABLE_ENTITY, "LEAD_CLOSED");
        assertThat(members.created()).hasSize(1);
    }

    @Test
    void aLostLeadCanStillConvert() {
        String id = createdId(reception());
        ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "LOST", "lostReason", "Too expensive")));

        JsonNode lead = ok(convert(id, convertBody("199612345678"))).path("lead");

        assertThat(lead.path("status").asText()).isEqualTo("CONVERTED");
        assertThat(lead.path("lostReason").isNull()).isTrue();
    }

    @Test
    void memberFieldErrorsPassThroughAndTheLeadStaysOpen() {
        String id = createdId(reception());
        Map<String, Object> body = convertBody("199612345678");
        body.put("firstName", " ");

        JsonNode problem = assertProblem(convert(id, body), HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("firstName:REQUIRED");
        assertThat(lead(id).path("status").asText()).isEqualTo("NEW");
    }

    @Test
    void aDuplicateIdNamesTheExistingMember() {
        String id = createdId(reception());

        JsonNode problem = assertProblem(convert(id, convertBody(FakeMemberApi.DUPLICATE_ID)),
                HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");

        assertThat(problem.path("existingMemberId").asText())
                .isEqualTo(FakeMemberApi.EXISTING_MEMBER.toString());
        assertThat(problem.path("existingMemberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(fieldErrors(problem)).containsExactly("idNumber:ID_NUMBER_ALREADY_EXISTS");
        assertThat(lead(id).path("status").asText()).isEqualTo("NEW");
    }

    @Test
    void aRegistrationThatRollsBackLeavesTheLeadOpen() {
        String id = createdId(reception());
        members.failAfterEvent(true);

        ResponseEntity<JsonNode> response = convert(id, convertBody("199612345678"));

        assertThat(response.getStatusCode().is5xxServerError()).as("%s", response.getBody())
                .isTrue();
        JsonNode lead = lead(id);
        assertThat(lead.path("status").asText()).isEqualTo("NEW");
        assertThat(lead.path("convertedMember").isNull()).isTrue();
    }

    @Test
    void anotherHomeBranchMustBeTheCallers() {
        String id = createdId(reception());
        Map<String, Object> body = convertBody("199612345678");
        body.put("homeBranchId", NUGEGODA.toString());

        assertProblem(convert(id, body), HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertThat(members.created()).isEmpty();
    }

    @Test
    void theListenerConvertsForAnyCallerAndIgnoresDeskRegistrations() {
        String id = createdId(reception());
        UUID member = UUID.randomUUID();

        transactions.executeWithoutResult(status -> {
            try (TenantContext.Scope ignored = TenantContext.enter(ATLAS)) {
                events.publishEvent(new MemberCreatedEvent(UUID.randomUUID(), ATLAS,
                        "MEM-000900", COLOMBO, null, Instant.now()));
                events.publishEvent(new MemberCreatedEvent(member, ATLAS, "MEM-000901", COLOMBO,
                        UUID.fromString(id), Instant.now()));
            }
        });

        JsonNode lead = lead(id);
        assertThat(lead.path("status").asText()).isEqualTo("CONVERTED");
        assertThat(lead.path("convertedMember").path("memberNumber").asText())
                .isEqualTo("MEM-000901");
        assertThat(ok(call(owner(), HttpMethod.GET, LEADS + "?status=CONVERTED", null))
                .path("totalElements").asInt()).isEqualTo(1);
    }

    @Test
    void conversionRateCountsLeadsCreatedThisPeriod() {
        String converted = createdId(reception());
        createdId(reception());
        createdId(reception());
        createdId(reception());
        ok(convert(converted, convertBody("199612345678")));

        LocalDate today = LocalDate.now(ZoneId.of("Asia/Colombo"));
        try (TenantContext.Scope ignored = TenantContext.enter(ATLAS)) {
            DashboardMetric rate = metrics.metrics(DashboardRole.OWNER,
                    new DashboardQuery(today, today, null)).get(0);
            assertThat(rate.key()).isEqualTo("lead_conversion_rate");
            assertThat(rate.value()).isEqualByComparingTo(new BigDecimal("25.0"));
            assertThat(rate.previousValue()).as("no leads yesterday").isNull();

            DashboardMetric nugegoda = metrics.metrics(DashboardRole.OWNER,
                    new DashboardQuery(today, today, java.util.List.of(NUGEGODA))).get(0);
            assertThat(nugegoda.value()).isNull();
            assertThat(nugegoda.warning()).isNotBlank();
        }
    }
}
