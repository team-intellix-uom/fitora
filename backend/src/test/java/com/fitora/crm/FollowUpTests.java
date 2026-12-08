package com.fitora.crm;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.TenantContext;
import com.fitora.crm.service.CrmDashboardMetrics;
import com.fitora.reporting.api.DashboardMetric;
import com.fitora.reporting.api.DashboardQuery;
import com.fitora.reporting.api.DashboardRole;

/** Follow-ups, the work queue and {@code followups_due} (docs/api/crm.md#follow-ups). */
@EnabledIf("com.fitora.crm.CrmApiTestBase#databaseAvailable")
class FollowUpTests extends CrmApiTestBase {

    @Autowired
    CrmDashboardMetrics metrics;

    private String followUps(String leadId) {
        return LEADS + "/" + leadId + "/followups";
    }

    private JsonNode lead(String id) {
        return ok(call(reception(), HttpMethod.GET, LEADS + "/" + id, null));
    }

    private JsonNode schedule(String leadId, String dueAt) {
        var response = call(reception(), HttpMethod.POST, followUps(leadId),
                Map.of("action", "SCHEDULE", "channel", "CALL", "dueAt", dueAt));
        assertThat(response.getStatusCode()).as("%s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    @Test
    void schedulingSetsTheLeadsNextFollowUp() {
        String id = createdId(reception());
        String later = inMinutes(180);
        String sooner = inMinutes(60);

        schedule(id, later);
        JsonNode first = schedule(id, sooner);

        assertThat(first.path("status").asText()).isEqualTo("SCHEDULED");
        assertThat(first.path("overdue").asBoolean()).isFalse();
        assertThat(lead(id).path("nextFollowUpAt").asText()).isEqualTo(sooner);
        assertThat(lead(id).path("status").asText()).as("scheduling is no contact")
                .isEqualTo("NEW");
        JsonNode list = ok(call(reception(), HttpMethod.GET, followUps(id), null));
        assertThat(values(list, "dueAt")).containsExactly(sooner, later);
    }

    @Test
    void loggingAContactMovesANewLeadToContacted() {
        String id = createdId(reception());

        var response = call(reception(), HttpMethod.POST, followUps(id),
                Map.of("action", "LOG", "channel", "WHATSAPP", "outcome", "REACHED",
                        "notes", "Coming Saturday"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody().path("status").asText()).isEqualTo("DONE");
        assertThat(response.getBody().path("dueAt").isNull()).isTrue();
        JsonNode lead = lead(id);
        assertThat(lead.path("status").asText()).isEqualTo("CONTACTED");
        assertThat(lead.path("lastContactedAt").asText())
                .isEqualTo(response.getBody().path("completedAt").asText());
    }

    @Test
    void completingCanScheduleTheNextOne() {
        String id = createdId(reception());
        String fid = schedule(id, inMinutes(-10)).path("id").asText();
        String next = inMinutes(24 * 60);

        JsonNode done = ok(call(reception(), HttpMethod.POST,
                followUps(id) + "/" + fid + "/complete",
                Map.of("outcome", "NO_ANSWER", "next", Map.of("channel", "SMS", "dueAt", next))));

        assertThat(done.path("completed").path("status").asText()).isEqualTo("DONE");
        assertThat(done.path("completed").path("outcome").asText()).isEqualTo("NO_ANSWER");
        assertThat(done.path("next").path("dueAt").asText()).isEqualTo(next);
        JsonNode lead = lead(id);
        assertThat(lead.path("nextFollowUpAt").asText()).isEqualTo(next);
        assertThat(lead.path("status").asText()).isEqualTo("CONTACTED");
        assertThat(lead.path("overdue").asBoolean()).isFalse();

        assertProblem(call(reception(), HttpMethod.POST, followUps(id) + "/" + fid + "/complete",
                Map.of("outcome", "REACHED")), HttpStatus.UNPROCESSABLE_ENTITY,
                "FOLLOWUP_NOT_SCHEDULED");
    }

    @Test
    void rescheduleAndCancelKeepTheSummaryInStep() {
        String id = createdId(reception());
        String fid = schedule(id, inMinutes(60)).path("id").asText();
        String moved = inMinutes(300);

        Map<String, Object> patch = new HashMap<>();
        patch.put("dueAt", moved);
        patch.put("channel", "VISIT");
        JsonNode rescheduled = ok(call(reception(), HttpMethod.PATCH,
                followUps(id) + "/" + fid, patch));
        assertThat(rescheduled.path("channel").asText()).isEqualTo("VISIT");
        assertThat(lead(id).path("nextFollowUpAt").asText()).isEqualTo(moved);

        JsonNode cancelled = ok(call(reception(), HttpMethod.POST,
                followUps(id) + "/" + fid + "/cancel", null));
        assertThat(cancelled.path("status").asText()).isEqualTo("CANCELLED");
        assertThat(lead(id).path("nextFollowUpAt").isNull()).isTrue();

        assertProblem(call(reception(), HttpMethod.POST, followUps(id) + "/"
                + java.util.UUID.randomUUID() + "/cancel", null),
                HttpStatus.NOT_FOUND, "FOLLOWUP_NOT_FOUND");
    }

    @Test
    void invalidFollowUps() {
        String id = createdId(reception());

        JsonNode problem = assertProblem(call(reception(), HttpMethod.POST, followUps(id),
                Map.of("action", "SCHEDULE", "dueAt", inMinutes(60 * 24 * 400))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("channel:REQUIRED",
                "dueAt:OUT_OF_RANGE");

        problem = assertProblem(call(reception(), HttpMethod.POST, followUps(id),
                Map.of("action", "LOG", "channel", "CALL", "completedAt", inMinutes(60))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("outcome:REQUIRED",
                "completedAt:IN_FUTURE");

        String fid = schedule(id, inMinutes(60)).path("id").asText();
        problem = assertProblem(call(reception(), HttpMethod.POST,
                followUps(id) + "/" + fid + "/complete",
                Map.of("outcome", "REACHED", "next", Map.of("channel", "CALL"))),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("next.dueAt:REQUIRED");
    }

    @Test
    void aClosedLeadTakesNoFollowUps() {
        String id = createdId(reception());
        ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "LOST", "lostReason", "No reply")));

        assertProblem(call(reception(), HttpMethod.POST, followUps(id),
                Map.of("action", "SCHEDULE", "channel", "CALL", "dueAt", inMinutes(60))),
                HttpStatus.UNPROCESSABLE_ENTITY, "LEAD_CLOSED");
    }

    @Test
    void theQueueListsDueFollowUpsOfOpenLeadsSoonestFirst() {
        String a = createdId(reception());
        String b = createdId(reception());
        String lost = createdId(reception());
        String overdue = schedule(a, inMinutes(-120)).path("id").asText();
        String upcoming = schedule(b, inMinutes(60 * 24 * 3)).path("id").asText();
        schedule(lost, inMinutes(-60));
        ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + lost + "/status",
                Map.of("status", "LOST", "lostReason", "No reply")));

        JsonNode late = ok(call(reception(), HttpMethod.GET, LEADS + "/followups?due=OVERDUE",
                null));
        assertThat(values(late.path("content"), "id")).containsExactly(overdue);
        JsonNode row = late.path("content").get(0);
        assertThat(row.path("overdue").asBoolean()).isTrue();
        assertThat(row.path("lead").path("id").asText()).isEqualTo(a);
        assertThat(row.path("lead").path("fullName").asText()).startsWith("Nimali");

        assertThat(values(ok(call(reception(), HttpMethod.GET, LEADS + "/followups", null))
                .path("content"), "id")).as("default DUE").containsExactly(overdue);
        assertThat(values(ok(call(reception(), HttpMethod.GET,
                LEADS + "/followups?due=UPCOMING", null)).path("content"), "id"))
                .containsExactly(upcoming);
    }

    @Test
    void followUpsDueCountsOverdueAndTodayInTheBranches() {
        String a = createdId(reception());
        schedule(a, inMinutes(-60 * 24 * 2));
        schedule(createdId(reception()), inMinutes(-5));
        schedule(createdId(reception()), inMinutes(60 * 24 * 2));
        Map<String, Object> nugegoda = leadBody();
        nugegoda.put("branchId", NUGEGODA.toString());
        nugegoda.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", inMinutes(-30)));
        created(owner(), nugegoda);

        LocalDate today = LocalDate.now(ZoneId.of("Asia/Colombo"));
        try (TenantContext.Scope ignored = TenantContext.enter(ATLAS)) {
            List<DashboardMetric> reception = metrics.metrics(DashboardRole.RECEPTION,
                    new DashboardQuery(today, today, List.of(COLOMBO)));
            assertThat(reception).singleElement().satisfies(m -> {
                assertThat(m.key()).isEqualTo("followups_due");
                assertThat(m.value()).isEqualByComparingTo(BigDecimal.valueOf(2));
            });
            DashboardMetric all = metrics.metrics(DashboardRole.OWNER,
                    new DashboardQuery(today, today, null)).get(1);
            assertThat(all.value()).isEqualByComparingTo(BigDecimal.valueOf(3));
        }
    }
}
