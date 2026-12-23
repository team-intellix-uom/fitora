package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code POST /api/v1/members}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberRegistrationTests extends MemberApiTestBase {

    @Test
    void registersAnActiveMemberWithTheNextNumber() {
        Map<String, Object> body = validRegisterBody();
        body.put("email", "  Nimal@Example.COM ");
        body.put("idNumber", "199407201234");

        ResponseEntity<JsonNode> response = register(body);

        assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                .isEqualTo(HttpStatus.CREATED);
        JsonNode member = response.getBody();
        assertThat(response.getHeaders().getLocation()).isNotNull();
        assertThat(response.getHeaders().getLocation().getPath())
                .isEqualTo(MEMBERS + "/" + member.get("id").asText());
        assertThat(member.get("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(member.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(member.get("email").asText()).isEqualTo("nimal@example.com");
        assertThat(member.get("idNumber").asText()).isEqualTo("199407201234");
        assertThat(member.get("homeBranchId").asText()).isEqualTo(MAIN_BRANCH.toString());
        assertThat(member.get("homeBranchName").asText()).isEqualTo(MAIN_BRANCH_NAME);
        assertThat(member.get("joinedOn").asText()).isEqualTo(today().toString());
        assertThat(member.get("portalAccess").asText()).isEqualTo("NONE");
        assertThat(member.get("qrToken").asText()).matches("[A-Za-z0-9_-]{43}");
        assertThat(member.get("archivedAt").isNull()).isTrue();
        assertThat(member.get("emergencyContacts")).hasSize(1);
        assertThat(member.get("emergencyContacts").get(0).get("id").asText()).isNotBlank();
        assertThat(member.get("healthWarnings")).hasSize(1);
        assertThat(member.get("activeHealthWarningCount").asInt()).isEqualTo(1);
        assertThat(member.get("highestActiveSeverity").asText()).isEqualTo("MEDIUM");
        assertThat(member.has("tenantId")).isFalse();

        assertThat(registered(validRegisterBody()).get("memberNumber").asText()).isEqualTo("MEM-000002");
    }

    @Test
    void trimsNamesPhonesAndEmailBeforeValidating() {
        Map<String, Object> body = validRegisterBody();
        // 60 characters once trimmed: valid, although the raw value is longer.
        body.put("firstName", "  " + "N".repeat(60) + " ");
        body.put("lastName", "\tPerera ");
        body.put("preferredName", " Nim ");
        body.put("phone", " +94771234567  ");
        body.put("email", " nimal@example.com ");
        @SuppressWarnings("unchecked")
        Map<String, Object> contact = ((List<Map<String, Object>>) body.get("emergencyContacts")).get(0);
        contact.put("name", " Kamala Perera ");
        contact.put("phone", " +94711234567 ");
        contact.put("alternatePhone", " +94712222222 ");

        JsonNode member = registered(body);

        assertThat(member.get("firstName").asText()).isEqualTo("N".repeat(60));
        assertThat(member.get("lastName").asText()).isEqualTo("Perera");
        assertThat(member.get("preferredName").asText()).isEqualTo("Nim");
        assertThat(member.get("phone").asText()).isEqualTo("+94771234567");
        assertThat(member.get("email").asText()).isEqualTo("nimal@example.com");
        JsonNode savedContact = member.get("emergencyContacts").get(0);
        assertThat(savedContact.get("name").asText()).isEqualTo("Kamala Perera");
        assertThat(savedContact.get("phone").asText()).isEqualTo("+94711234567");
        assertThat(savedContact.get("alternatePhone").asText()).isEqualTo("+94712222222");
    }

    @Test
    void whitespaceOnlyValuesAreStillMissing() {
        Map<String, Object> body = validRegisterBody();
        body.put("lastName", "   ");
        body.put("phone", "  ");
        body.put("email", "   ");

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder("lastName:REQUIRED", "phone:REQUIRED");
    }

    @Test
    void registersInTheBodysHomeBranchWhenGiven() {
        Map<String, Object> body = validRegisterBody();
        body.put("homeBranchId", OTHER_BRANCH.toString());

        JsonNode member = registered(body);

        assertThat(member.get("homeBranchId").asText()).isEqualTo(OTHER_BRANCH.toString());
        assertThat(member.get("homeBranchName").asText()).isEqualTo(OTHER_BRANCH_NAME);
    }

    @Test
    void rejectsInvalidFieldsWithFieldErrors() {
        Map<String, Object> body = validRegisterBody();
        body.put("firstName", " ");
        body.put("phone", "0771234567");
        body.put("idNumber", "12345");
        body.put("dateOfBirth", today().plusDays(1).toString());
        body.put("joinedOn", today().plusDays(1).toString());
        body.put("emergencyContacts", List.of());

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "firstName:REQUIRED",
                "phone:INVALID_PHONE",
                "idNumber:INVALID_NIC",
                "dateOfBirth:IN_FUTURE",
                "joinedOn:IN_FUTURE",
                "emergencyContacts:MIN_ONE");
    }

    @Test
    void reportsNestedFieldsByTheirPropertyPath() {
        Map<String, Object> body = validRegisterBody();
        @SuppressWarnings("unchecked")
        Map<String, Object> contact = ((List<Map<String, Object>>) body.get("emergencyContacts")).get(0);
        contact.put("phone", "123");
        @SuppressWarnings("unchecked")
        Map<String, Object> address = (Map<String, Object>) body.get("address");
        address.put("city", "");
        body.put("firstName", "x".repeat(61));

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactlyInAnyOrder(
                "emergencyContacts[0].phone:INVALID_PHONE",
                "address.city:REQUIRED",
                "firstName:TOO_LONG");
    }

    @Test
    void requiresEmailForPortalAccess() {
        Map<String, Object> body = validRegisterBody();
        body.put("email", null);
        body.put("createPortalAccess", true);

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("email:REQUIRED");
    }

    @Test
    void rejectsAnUnknownEnumValue() {
        Map<String, Object> body = validRegisterBody();
        body.put("gender", "ROBOT");

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("gender:INVALID_FORMAT");
    }

    @Test
    void refusesADuplicateIdNumber() {
        Map<String, Object> first = validRegisterBody();
        first.put("idType", "PASSPORT");
        first.put("idNumber", "N1234567");
        JsonNode existing = registered(first);

        Map<String, Object> second = validRegisterBody();
        second.put("idType", "PASSPORT");
        second.put("idNumber", " n1234567 ");

        JsonNode problem = assertProblem(register(second), HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");

        assertThat(problem.get("existingMemberId").asText()).isEqualTo(existing.get("id").asText());
        assertThat(problem.get("existingMemberNumber").asText()).isEqualTo("MEM-000001");
    }

    @Test
    void sameNumberWithAnotherIdTypeIsNotADuplicate() {
        Map<String, Object> first = validRegisterBody();
        first.put("idType", "PASSPORT");
        first.put("idNumber", "A1234567");
        registered(first);

        Map<String, Object> second = validRegisterBody();
        second.put("idType", "DRIVING_LICENCE");
        second.put("idNumber", "A1234567");

        assertThat(register(second).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void requiresTheBranchHeader() {
        assertProblem(call(HttpMethod.POST, MEMBERS, validRegisterBody(), null),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
    }

    @Test
    void forbidsABranchHeaderOutsideThisGym() {
        assertProblem(call(HttpMethod.POST, MEMBERS, validRegisterBody(), PULSE_BRANCH),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(HttpMethod.POST, MEMBERS, validRegisterBody(), UUID.randomUUID()),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM member", Long.class)).isZero();
    }

    @Test
    void rejectsAHomeBranchOfAnotherGym() {
        Map<String, Object> body = validRegisterBody();
        body.put("homeBranchId", PULSE_BRANCH.toString());

        JsonNode problem = assertProblem(register(body), HttpStatus.BAD_REQUEST,
                "BRANCH_NOT_IN_TENANT");

        assertThat(fieldErrors(problem)).containsExactly("homeBranchId:BRANCH_NOT_IN_TENANT");
    }

    @Test
    void rejectsAnUnknownHomeBranch() {
        Map<String, Object> body = validRegisterBody();
        body.put("homeBranchId", UUID.randomUUID().toString());

        assertProblem(register(body), HttpStatus.BAD_REQUEST, "BRANCH_NOT_IN_TENANT");
    }

    @Test
    void aRefusedRegistrationUsesNoNumber() {
        Map<String, Object> body = validRegisterBody();
        registered(body);
        assertProblem(register(body), HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");

        assertThat(registered(validRegisterBody()).get("memberNumber").asText())
                .isEqualTo("MEM-000002");
    }

    /** Members registered before SequenceService: the migration starts the counter after them. */
    @Test
    void numberingContinuesAfterMembersFromBeforeTheSequence() {
        registered(validRegisterBody());
        registered(validRegisterBody());
        jdbc.update("DELETE FROM tenant_sequences WHERE prefix = 'MEM'");

        new ResourceDatabasePopulator(new ClassPathResource(
                "db/migration/V202612231220__member_sequence_start.sql"))
                .execute(jdbc.getDataSource());

        assertThat(registered(validRegisterBody()).get("memberNumber").asText())
                .isEqualTo("MEM-000003");
        assertThat(registeredInPulse(validRegisterBody()).get("memberNumber").asText())
                .isEqualTo("MEM-000001");
    }

    @Test
    void concurrentRegistrationsGetDistinctNumbers() throws Exception {
        int count = 6;
        List<Map<String, Object>> bodies = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            bodies.add(validRegisterBody());
        }
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(count);
        try {
            List<Future<ResponseEntity<JsonNode>>> results = new ArrayList<>();
            for (Map<String, Object> body : bodies) {
                Callable<ResponseEntity<JsonNode>> task = () -> {
                    start.await();
                    return register(body);
                };
                results.add(pool.submit(task));
            }
            start.countDown();

            List<String> numbers = new ArrayList<>();
            for (Future<ResponseEntity<JsonNode>> result : results) {
                ResponseEntity<JsonNode> response = result.get(30, TimeUnit.SECONDS);
                assertThat(response.getStatusCode()).as("body: %s", response.getBody())
                        .isEqualTo(HttpStatus.CREATED);
                numbers.add(response.getBody().get("memberNumber").asText());
            }
            assertThat(numbers).containsExactlyInAnyOrder(
                    "MEM-000001", "MEM-000002", "MEM-000003", "MEM-000004", "MEM-000005", "MEM-000006");
        } finally {
            pool.shutdownNow();
        }
    }
}
