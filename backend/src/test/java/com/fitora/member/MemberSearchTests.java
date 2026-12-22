package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;

/** {@code GET /api/v1/members}. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberSearchTests extends MemberApiTestBase {

    /** Registers {@code count} members: number i has last name "Member{i}" and phone +9477123450{i}. */
    private List<JsonNode> registerMany(int count) {
        List<JsonNode> created = new ArrayList<>();
        for (int i = 1; i <= count; i++) {
            Map<String, Object> body = validRegisterBody();
            body.put("lastName", "Member%02d".formatted(i));
            body.put("phone", "+947712345%02d".formatted(i));
            body.put("email", "member%02d@example.com".formatted(i));
            created.add(registered(body));
        }
        return created;
    }

    private static List<String> lastNames(JsonNode page) {
        List<String> names = new ArrayList<>();
        page.get("content").forEach(m -> names.add(m.get("lastName").asText()));
        return names;
    }

    private JsonNode search(String query) {
        ResponseEntity<JsonNode> response = get(MEMBERS + "?" + query);
        assertThat(response.getStatusCode()).as("body: %s", response.getBody()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    @Test
    void pagesThroughMembers() {
        registerMany(25);

        JsonNode first = search("page=0&size=10&sort=memberNumber,asc");
        JsonNode last = search("page=2&size=10&sort=memberNumber,asc");

        assertThat(first.get("content")).hasSize(10);
        assertThat(first.get("page").asInt()).isZero();
        assertThat(first.get("size").asInt()).isEqualTo(10);
        assertThat(first.get("totalElements").asLong()).isEqualTo(25);
        assertThat(first.get("totalPages").asInt()).isEqualTo(3);
        assertThat(lastNames(first).get(0)).isEqualTo("Member01");
        assertThat(lastNames(last)).containsExactly(
                "Member21", "Member22", "Member23", "Member24", "Member25");
    }

    @Test
    void returnsSummaryRows() {
        registerMany(1);

        JsonNode row = search("").get("content").get(0);

        assertThat(row.get("memberNumber").asText()).isEqualTo("MEM-000001");
        assertThat(row.get("homeBranchName").asText()).isEqualTo(MAIN_BRANCH_NAME);
        assertThat(row.get("activeHealthWarningCount").asInt()).isEqualTo(1);
        assertThat(row.get("highestActiveSeverity").asText()).isEqualTo("MEDIUM");
        assertThat(row.has("idNumber")).isFalse();
        assertThat(row.has("emergencyContacts")).isFalse();
    }

    @Test
    void sortsDescending() {
        registerMany(3);

        assertThat(lastNames(search("sort=lastName,desc")))
                .containsExactly("Member03", "Member02", "Member01");
    }

    @Test
    void capsThePageSizeAt100() {
        registerMany(1);

        assertThat(search("size=500").get("size").asInt()).isEqualTo(100);
    }

    @Test
    void searchesByNameNumberPhoneEmailAndId() {
        List<JsonNode> members = registerMany(12);

        assertThat(lastNames(search("search=member03"))).containsExactly("Member03");
        assertThat(lastNames(search("search=MEM-000004"))).containsExactly("Member04");
        assertThat(lastNames(search("search=000005"))).containsExactly("Member05");
        assertThat(lastNames(search("search=0771234506"))).containsExactly("Member06");
        assertThat(lastNames(search("search=%2B94771234507"))).containsExactly("Member07");
        assertThat(lastNames(search("search=MEMBER08@example"))).containsExactly("Member08");
        assertThat(lastNames(search("search=" + members.get(8).get("idNumber").asText())))
                .containsExactly("Member09");
        assertThat(search("search=nobody").get("totalElements").asLong()).isZero();
    }

    @Test
    void ignoresASearchShorterThanTwoCharacters() {
        registerMany(3);

        assertThat(search("search=z").get("totalElements").asLong()).isEqualTo(3);
    }

    @Test
    void treatsLikeWildcardsLiterally() {
        registerMany(3);

        assertThat(search("search=%25%25").get("totalElements").asLong()).isZero();
        assertThat(search("search=__").get("totalElements").asLong()).isZero();
    }

    @Test
    void hidesArchivedMembersUnlessAsked() {
        List<JsonNode> members = registerMany(3);
        post(MEMBERS + "/" + members.get(0).get("id").asText() + "/archive", null);

        assertThat(lastNames(search("sort=lastName,asc"))).containsExactly("Member02", "Member03");
        assertThat(lastNames(search("status=ARCHIVED"))).containsExactly("Member01");
        assertThat(search("status=ACTIVE&status=ARCHIVED").get("totalElements").asLong()).isEqualTo(3);
    }

    @Test
    void listsOnlyTheCurrentBranchAndTenant() {
        registerMany(2);
        Map<String, Object> elsewhere = validRegisterBody();
        elsewhere.put("lastName", "Elsewhere");
        elsewhere.put("homeBranchId", OTHER_BRANCH.toString());
        registered(elsewhere);
        Map<String, Object> otherGym = validRegisterBody();
        otherGym.put("lastName", "OtherGym");
        registeredInPulse(otherGym);

        assertThat(lastNames(search("sort=lastName,asc"))).containsExactly("Member01", "Member02");
        assertThat(lastNames(call(HttpMethod.GET, MEMBERS, null, OTHER_BRANCH).getBody()))
                .containsExactly("Elsewhere");
    }

    @Test
    void rejectsAnUnknownSortField() {
        JsonNode problem = assertProblem(get(MEMBERS + "?sort=idNumber,asc"),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("sort:INVALID_SORT");
    }

    @Test
    void rejectsAnUnknownStatus() {
        JsonNode problem = assertProblem(get(MEMBERS + "?status=GONE"),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("status:INVALID_FORMAT");
    }

    @Test
    void requiresTheBranchHeader() {
        assertProblem(call(HttpMethod.GET, MEMBERS, null, null),
                HttpStatus.BAD_REQUEST, "BRANCH_REQUIRED");
    }

    @Test
    void forbidsABranchHeaderOutsideThisGym() {
        registerMany(1);

        assertProblem(call(HttpMethod.GET, MEMBERS, null, PULSE_BRANCH),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
        assertProblem(call(HttpMethod.GET, MEMBERS, null, UUID.randomUUID()),
                HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    @Test
    void namesEachRowsHomeBranch() {
        registerMany(1);
        Map<String, Object> elsewhere = validRegisterBody();
        elsewhere.put("homeBranchId", OTHER_BRANCH.toString());
        registered(elsewhere);

        JsonNode nugegoda = call(HttpMethod.GET, MEMBERS, null, OTHER_BRANCH).getBody();

        assertThat(nugegoda.get("content").get(0).get("homeBranchName").asText())
                .isEqualTo(OTHER_BRANCH_NAME);
        assertThat(search("").get("content").get(0).get("homeBranchName").asText())
                .isEqualTo(MAIN_BRANCH_NAME);
    }
}
