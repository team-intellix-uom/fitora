package com.fitora.crm;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code /api/v1/leads}: create, list, read, update, status and delete (docs/api/crm.md#leads). */
@EnabledIf("com.fitora.crm.CrmApiTestBase#databaseAvailable")
class LeadTests extends CrmApiTestBase {

    @Test
    void createsANewLeadInTheCurrentBranch() {
        Map<String, Object> body = leadBody();
        body.put("email", "  Nimali@Example.COM ");
        body.put("interest", "Weight loss");

        ResponseEntity<JsonNode> response = call(reception(), HttpMethod.POST, LEADS, body);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode lead = response.getBody();
        assertThat(response.getHeaders().getLocation()).hasToString(LEADS + "/" + lead.path("id").asText());
        assertThat(lead.path("status").asText()).isEqualTo("NEW");
        assertThat(lead.path("branchId").asText()).isEqualTo(COLOMBO.toString());
        assertThat(lead.path("branchName").asText()).isEqualTo("Colombo");
        assertThat(lead.path("email").asText()).isEqualTo("nimali@example.com");
        assertThat(lead.path("fullName").asText()).startsWith("Nimali Perera");
        assertThat(lead.path("nextFollowUpAt").isNull()).isTrue();
        assertThat(lead.path("overdue").asBoolean()).isFalse();
        assertThat(lead.path("convertedMember").isNull()).isTrue();

        JsonNode read = ok(call(reception(), HttpMethod.GET, LEADS + "/" + lead.path("id").asText(),
                null));
        assertThat(read.path("interest").asText()).isEqualTo("Weight loss");
    }

    @Test
    void createWithAFirstFollowUpSchedulesIt() {
        Map<String, Object> body = leadBody();
        String due = inMinutes(60);
        body.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", due));

        JsonNode lead = created(reception(), body);

        assertThat(lead.path("nextFollowUpAt").asText()).isEqualTo(due);
        JsonNode followUps = ok(call(reception(), HttpMethod.GET,
                LEADS + "/" + lead.path("id").asText() + "/followups", null));
        assertThat(values(followUps, "status")).containsExactly("SCHEDULED");
    }

    @Test
    void theBranchComesFromTheHeaderOrAUsableBranch() {
        As noHeader = new As(RECEPTIONIST, ATLAS, List.of(COLOMBO), null);
        assertProblem(call(noHeader, HttpMethod.POST, LEADS, leadBody()),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");

        Map<String, Object> elsewhere = leadBody();
        elsewhere.put("branchId", NUGEGODA.toString());
        assertProblem(call(reception(), HttpMethod.POST, LEADS, elsewhere),
                HttpStatus.FORBIDDEN, "FORBIDDEN");

        Map<String, Object> otherGym = leadBody();
        otherGym.put("branchId", KANDY.toString());
        JsonNode problem = assertProblem(call(owner(), HttpMethod.POST, LEADS, otherGym),
                HttpStatus.BAD_REQUEST, "BRANCH_NOT_IN_TENANT");
        assertThat(fieldErrors(problem)).containsExactly("branchId:BRANCH_NOT_IN_TENANT");

        Map<String, Object> ownersChoice = leadBody();
        ownersChoice.put("branchId", NUGEGODA.toString());
        assertThat(created(owner(), ownersChoice).path("branchName").asText())
                .isEqualTo("Nugegoda");
    }

    @Test
    void invalidFieldsAreReportedTogether() {
        Map<String, Object> body = leadBody();
        body.put("firstName", "  ");
        body.put("phone", "0771234567");
        body.put("email", "not-an-email");
        body.put("notes", "x".repeat(1001));
        body.remove("source");

        JsonNode problem = assertProblem(call(reception(), HttpMethod.POST, LEADS, body),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("firstName:REQUIRED",
                "phone:INVALID_PHONE", "email:INVALID_EMAIL", "notes:TOO_LONG",
                "source:REQUIRED");
    }

    @Test
    void oneOpenLeadPerPhone() {
        Map<String, Object> first = leadBody();
        String id = created(reception(), first).path("id").asText();

        Map<String, Object> again = leadBody();
        again.put("phone", first.get("phone"));
        JsonNode problem = assertProblem(call(reception(), HttpMethod.POST, LEADS, again),
                HttpStatus.CONFLICT, "LEAD_PHONE_EXISTS");
        assertThat(problem.path("existingLeadId").asText()).isEqualTo(id);
        assertThat(fieldErrors(problem)).containsExactly("phone:LEAD_PHONE_EXISTS");

        // A LOST lead no longer blocks the number...
        ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "LOST", "lostReason", "No reply")));
        created(reception(), again);
        // ...but reopening it would make two open leads.
        assertProblem(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "CONTACTED")), HttpStatus.CONFLICT, "LEAD_PHONE_EXISTS");
    }

    @Test
    void listsOpenLeadsOfTheBranchByDefault() {
        String open = createdId(reception());
        String lost = createdId(reception());
        ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + lost + "/status",
                Map.of("status", "LOST", "lostReason", "Too far")));
        Map<String, Object> nugegoda = leadBody();
        nugegoda.put("branchId", NUGEGODA.toString());
        String other = created(owner(), nugegoda).path("id").asText();

        JsonNode page = ok(call(reception(), HttpMethod.GET, LEADS, null));
        assertThat(values(page.path("content"), "id")).containsExactly(open);
        assertThat(page.path("totalElements").asInt()).isEqualTo(1);

        JsonNode lostOnly = ok(call(reception(), HttpMethod.GET, LEADS + "?status=LOST", null));
        assertThat(values(lostOnly.path("content"), "id")).containsExactly(lost);

        JsonNode everywhere = ok(call(owner(), HttpMethod.GET,
                LEADS + "?branchId=ALL&status=NEW&status=LOST&sort=createdAt,asc", null));
        assertThat(values(everywhere.path("content"), "id")).containsExactly(open, lost, other);

        assertProblem(call(reception(), HttpMethod.GET, LEADS + "?branchId=ALL", null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void searchesNamesEmailAndLocalPhoneNumbers() {
        Map<String, Object> body = leadBody();
        body.put("firstName", "Kasuni");
        body.put("lastName", "Silva");
        body.put("phone", "+94719876543");
        body.put("email", "kasuni@mail.lk");
        String id = created(reception(), body).path("id").asText();
        createdId(reception());

        for (String search : List.of("kasuni", "SILVA", "kasuni silva", "0719876543", "9876",
                "mail.lk")) {
            JsonNode page = ok(call(reception(), HttpMethod.GET, LEADS + "?search=" + search
                    .replace(" ", "%20"), null));
            assertThat(values(page.path("content"), "id")).as(search).containsExactly(id);
        }
    }

    @Test
    void filtersBySourceAndFollowUpState() {
        Map<String, Object> referral = leadBody();
        referral.put("source", "REFERRAL");
        referral.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", inMinutes(-30)));
        String overdue = created(reception(), referral).path("id").asText();
        String none = createdId(reception());

        assertThat(values(ok(call(reception(), HttpMethod.GET, LEADS + "?source=REFERRAL", null))
                .path("content"), "id")).containsExactly(overdue);
        JsonNode late = ok(call(reception(), HttpMethod.GET, LEADS + "?followUp=OVERDUE", null));
        assertThat(values(late.path("content"), "id")).containsExactly(overdue);
        assertThat(late.path("content").get(0).path("overdue").asBoolean()).isTrue();
        assertThat(values(ok(call(reception(), HttpMethod.GET, LEADS + "?followUp=NONE", null))
                .path("content"), "id")).containsExactly(none);
    }

    @Test
    void anotherGymsLeadIsNotFoundAndAnotherBranchsIsForbidden() {
        String id = createdId(owner());
        As pulseOwner = new As(OWNER, PULSE, null, KANDY);
        assertProblem(call(pulseOwner, HttpMethod.GET, LEADS + "/" + id, null),
                HttpStatus.NOT_FOUND, "LEAD_NOT_FOUND");

        Map<String, Object> nugegoda = leadBody();
        nugegoda.put("branchId", NUGEGODA.toString());
        String other = created(owner(), nugegoda).path("id").asText();
        assertProblem(call(reception(), HttpMethod.GET, LEADS + "/" + other, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void patchChangesOnlyTheSentFields() {
        Map<String, Object> body = leadBody();
        body.put("interest", "PT");
        String id = created(reception(), body).path("id").asText();

        Map<String, Object> patch = new java.util.HashMap<>();
        patch.put("lastName", null);
        patch.put("source", "PHONE");
        JsonNode lead = ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + id, patch));

        assertThat(lead.path("lastName").isNull()).isTrue();
        assertThat(lead.path("source").asText()).isEqualTo("PHONE");
        assertThat(lead.path("interest").asText()).as("left out").isEqualTo("PT");

        Map<String, Object> clearRequired = new java.util.HashMap<>();
        clearRequired.put("firstName", null);
        JsonNode problem = assertProblem(call(reception(), HttpMethod.PATCH, LEADS + "/" + id,
                clearRequired), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("firstName:REQUIRED");
    }

    @Test
    void statusRules() {
        String id = createdId(reception());
        String path = LEADS + "/" + id + "/status";

        JsonNode problem = assertProblem(call(reception(), HttpMethod.PATCH, path,
                Map.of("status", "LOST")), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        assertThat(fieldErrors(problem)).containsExactly("lostReason:REQUIRED");
        assertProblem(call(reception(), HttpMethod.PATCH, path, Map.of("status", "CONVERTED")),
                HttpStatus.UNPROCESSABLE_ENTITY, "CONVERSION_REQUIRED");

        JsonNode trial = ok(call(reception(), HttpMethod.PATCH, path, Map.of("status", "TRIAL")));
        assertThat(trial.path("status").asText()).isEqualTo("TRIAL");
        JsonNode same = ok(call(reception(), HttpMethod.PATCH, path, Map.of("status", "TRIAL")));
        assertThat(same.path("statusChangedAt").asText())
                .as("no-op").isEqualTo(trial.path("statusChangedAt").asText());
    }

    @Test
    void losingALeadCancelsItsScheduledFollowUps() {
        Map<String, Object> body = leadBody();
        body.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", inMinutes(120)));
        String id = created(reception(), body).path("id").asText();

        JsonNode lost = ok(call(reception(), HttpMethod.PATCH, LEADS + "/" + id + "/status",
                Map.of("status", "LOST", "lostReason", " Joined another gym ")));

        assertThat(lost.path("lostReason").asText()).isEqualTo("Joined another gym");
        assertThat(lost.path("nextFollowUpAt").isNull()).isTrue();
        JsonNode followUps = ok(call(reception(), HttpMethod.GET, LEADS + "/" + id + "/followups",
                null));
        assertThat(values(followUps, "status")).containsExactly("CANCELLED");
    }

    @Test
    void onlyTheOwnerDeletesAndFollowUpsGoToo() {
        Map<String, Object> body = leadBody();
        body.put("firstFollowUp", Map.of("channel", "CALL", "dueAt", inMinutes(60)));
        String id = created(reception(), body).path("id").asText();

        assertProblem(call(reception(), HttpMethod.DELETE, LEADS + "/" + id, null),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertThat(call(owner(), HttpMethod.DELETE, LEADS + "/" + id, null).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        assertProblem(call(owner(), HttpMethod.GET, LEADS + "/" + id, null),
                HttpStatus.NOT_FOUND, "LEAD_NOT_FOUND");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM lead_followup", Integer.class))
                .isZero();
    }
}
