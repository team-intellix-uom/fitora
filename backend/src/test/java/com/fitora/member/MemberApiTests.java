package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.common.api.TenantContext;
import com.fitora.member.api.CreateMemberFromLead;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberApiStatus;
import com.fitora.member.api.MemberNotFoundException;
import com.fitora.member.api.MemberPickerItem;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberSummary;
import com.fitora.member.api.MemberValidationException;
import com.fitora.member.api.MemberValidationException.FieldProblem;

/** {@link MemberApi}, the member module's API for other modules. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberApiTests extends MemberApiTestBase {

    static final UUID TRAINER = UUID.fromString("00000000-0000-0000-0000-0000000000c1");

    @Autowired
    MemberApi api;

    @Test
    void getSummary() {
        JsonNode member = registered(validRegisterBody());
        UUID id = UUID.fromString(member.get("id").asText());

        MemberSummary summary = api.getSummary(id).orElseThrow();

        assertThat(summary.id()).isEqualTo(id);
        assertThat(summary.memberNumber()).isEqualTo("MEM-000001");
        assertThat(summary.fullName()).isEqualTo("Nimal Perera");
        assertThat(summary.photoUrl()).isNull();
        assertThat(summary.status()).isEqualTo(MemberApiStatus.ACTIVE);
        assertThat(summary.homeBranchId()).isEqualTo(MAIN_BRANCH);
        assertThat(summary.homeBranchName()).isEqualTo(MAIN_BRANCH_NAME);
        assertThat(summary.hasActiveHealthWarnings()).isTrue();

        put(MEMBERS + "/" + id + "/health-warnings", List.of());
        assertThat(api.getSummary(id).orElseThrow().hasActiveHealthWarnings()).isFalse();

        post(MEMBERS + "/" + id + "/archive", null);
        assertThat(api.getSummary(id).orElseThrow().status()).isEqualTo(MemberApiStatus.ARCHIVED);
    }

    @Test
    void getSummaryDoesNotFindUnknownOrOtherTenantMembers() {
        String id = registered(validRegisterBody()).get("id").asText();

        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertThat(api.getSummary(UUID.fromString(id))).isEmpty();
        }
        assertThat(api.getSummary(UUID.randomUUID())).isEmpty();
        assertThat(api.getSummary(null)).isEmpty();
    }

    @Test
    void findByQrTokenOnlyFindsTheCurrentToken() {
        JsonNode member = registered(validRegisterBody());
        String id = member.get("id").asText();
        String old = member.get("qrToken").asText();

        assertThat(api.findByQrToken(old)).map(MemberSummary::id).contains(UUID.fromString(id));

        String fresh = post(MEMBERS + "/" + id + "/qr-token", null).getBody().get("qrToken").asText();
        assertThat(api.findByQrToken(old)).isEmpty();
        assertThat(api.findByQrToken(fresh)).map(MemberSummary::id).contains(UUID.fromString(id));
        assertThat(api.findByQrToken("")).isEmpty();
        assertThat(api.findByQrToken(null)).isEmpty();

        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertThat(api.findByQrToken(fresh)).isEmpty();
        }
    }

    @Test
    void findPortalUserId() {
        UUID id = UUID.fromString(registered(validRegisterBody()).get("id").asText());
        assertThat(api.findPortalUserId(id)).as("no portal account").isEmpty();

        // Nothing sets it before auth.
        UUID user = UUID.randomUUID();
        jdbc.update("UPDATE member SET portal_user_id = ? WHERE id = ?", user, id);

        assertThat(api.findPortalUserId(id)).contains(user);
        assertThat(api.findPortalUserId(UUID.randomUUID())).isEmpty();
        assertThat(api.findPortalUserId(null)).isEmpty();
        try (TenantContext.Scope ignored = TenantContext.enter(PULSE)) {
            assertThat(api.findPortalUserId(id)).as("another gym's member").isEmpty();
        }
    }

    @Test
    void findByTrainerReturnsActiveAndInactiveMembers() {
        String first = registered(validRegisterBody()).get("id").asText();
        String second = registered(validRegisterBody()).get("id").asText();
        String archived = registered(validRegisterBody()).get("id").asText();
        registered(validRegisterBody());
        for (String id : List.of(first, second, archived)) {
            put(MEMBERS + "/" + id + "/trainer", Map.of("trainerId", TRAINER));
        }
        JsonNode secondMember = get(MEMBERS + "/" + second).getBody();
        Map<String, Object> inactive = updateBodyFrom(secondMember);
        inactive.put("status", "INACTIVE");
        put(MEMBERS + "/" + second, inactive);
        post(MEMBERS + "/" + archived + "/archive", null);

        List<MemberSummary> assigned = api.findByTrainer(TRAINER);

        assertThat(assigned).extracting(m -> m.id().toString()).containsExactly(first, second);
        assertThat(assigned.get(1).status()).isEqualTo(MemberApiStatus.INACTIVE);
        assertThat(api.findByTrainer(UUID.randomUUID())).isEmpty();
        assertThat(api.findByTrainer(null)).isEmpty();
    }

    @Test
    void assignTrainer() {
        UUID id = UUID.fromString(registered(validRegisterBody()).get("id").asText());

        assertThat(api.assignTrainer(id, TRAINER).assignedTrainerId()).isEqualTo(TRAINER);
        assertThat(get(MEMBERS + "/" + id).getBody().get("assignedTrainerId").asText())
                .isEqualTo(TRAINER.toString());
        assertThat(api.assignTrainer(id, null).assignedTrainerId()).isNull();
    }

    @Test
    void assignTrainerFollowsTheEndpointRules() {
        UUID id = UUID.fromString(registered(validRegisterBody()).get("id").asText());
        post(MEMBERS + "/" + id + "/archive", null);

        assertThatThrownBy(() -> api.assignTrainer(id, TRAINER))
                .isInstanceOfSatisfying(MemberRuleException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(e.getCode()).isEqualTo("MEMBER_ARCHIVED");
                });
        assertThatThrownBy(() -> api.assignTrainer(UUID.randomUUID(), TRAINER))
                .isInstanceOf(MemberNotFoundException.class);
    }

    @Test
    void searchForPicker() {
        Map<String, Object> amali = validRegisterBody();
        amali.put("firstName", "Amali");
        amali.put("lastName", "Fernando");
        amali.put("phone", "+94779876543");
        String amaliId = registered(amali).get("id").asText();
        Map<String, Object> kasun = validRegisterBody();
        kasun.put("firstName", "Kasun");
        kasun.put("lastName", "Fernando");
        String kasunId = registered(kasun).get("id").asText();
        registered(validRegisterBody());
        Map<String, Object> archived = validRegisterBody();
        archived.put("lastName", "Fernando");
        post(MEMBERS + "/" + registered(archived).get("id").asText() + "/archive", null);

        List<MemberPickerItem> byName = api.searchForPicker("fernando", 10);
        assertThat(byName).extracting(m -> m.id().toString()).containsExactly(amaliId, kasunId);
        assertThat(byName.get(0).phone()).isEqualTo("+94779876543");

        assertThat(api.searchForPicker("0779876543", 10)).extracting(m -> m.id().toString())
                .containsExactly(amaliId);
        assertThat(api.searchForPicker("MEM-000002", 10)).extracting(m -> m.id().toString())
                .containsExactly(kasunId);
        assertThat(api.searchForPicker("fernando", 1)).hasSize(1);
        assertThat(api.searchForPicker("fernando", 0)).hasSize(1);
        assertThat(api.searchForPicker("f", 10)).isEmpty();
        assertThat(api.searchForPicker(null, 10)).isEmpty();
    }

    @Test
    void createFromLeadRegistersAMember() {
        MemberSummary created = api.createFromLead(lead("199512345678"));

        assertThat(created.memberNumber()).isEqualTo("MEM-000001");
        assertThat(created.status()).isEqualTo(MemberApiStatus.ACTIVE);
        assertThat(created.homeBranchId()).isEqualTo(MAIN_BRANCH);
        assertThat(created.hasActiveHealthWarnings()).isFalse();

        JsonNode profile = get(MEMBERS + "/" + created.id()).getBody();
        assertThat(profile.get("firstName").asText()).isEqualTo("Dilan");
        assertThat(profile.get("email").asText()).isEqualTo("dilan@example.com");
        assertThat(profile.get("joinedOn").asText()).isEqualTo(today().toString());
        assertThat(profile.get("emergencyContacts")).hasSize(1);
        assertThat(profile.get("qrToken").asText()).isNotBlank();
    }

    @Test
    void createFromLeadUsesTheRegisterFieldRules() {
        CreateMemberFromLead valid = lead("199512345678");
        List<CreateMemberFromLead.EmergencyContact> badContact = new ArrayList<>(valid.emergencyContacts());
        badContact.add(new CreateMemberFromLead.EmergencyContact("Sunil", "Father", "0771234567", null));
        CreateMemberFromLead invalid = new CreateMemberFromLead(valid.leadId(), null, " ",
                valid.lastName(), null, "ROBOT", valid.dateOfBirth(), valid.phone(), "not-an-email",
                valid.address(), "NIC", "123", null, badContact);

        assertThatThrownBy(() -> api.createFromLead(invalid))
                .isInstanceOfSatisfying(MemberValidationException.class, e -> {
                    assertThat(e.getCode()).isEqualTo("VALIDATION_FAILED");
                    assertThat(e.getFieldProblems()).extracting(FieldProblem::toString)
                            .containsExactlyInAnyOrder(
                                    new FieldProblem("gender", "INVALID_FORMAT").toString(),
                                    new FieldProblem("homeBranchId", "REQUIRED").toString(),
                                    new FieldProblem("firstName", "REQUIRED").toString(),
                                    new FieldProblem("email", "INVALID_EMAIL").toString(),
                                    new FieldProblem("idNumber", "INVALID_NIC").toString(),
                                    new FieldProblem("emergencyContacts[1].phone", "INVALID_PHONE").toString());
                });
        assertThat(jdbc.queryForObject("SELECT count(*) FROM member", Integer.class)).isZero();
    }

    @Test
    void createFromLeadRefusesADuplicateId() {
        UUID existing = api.createFromLead(lead("199512345678")).id();

        assertThatThrownBy(() -> api.createFromLead(lead("199512345678")))
                .isInstanceOfSatisfying(MemberRuleException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(e.getCode()).isEqualTo("ID_NUMBER_ALREADY_EXISTS");
                    assertThat(e.getExtensions()).containsEntry("existingMemberId", existing);
                });
    }

    static CreateMemberFromLead lead(String nic) {
        return new CreateMemberFromLead(
                UUID.fromString("00000000-0000-0000-0000-0000000000d1"),
                MAIN_BRANCH,
                "Dilan", "Jayasuriya", null, "MALE", LocalDate.of(1995, 5, 1),
                "+94770001112", "Dilan@Example.com",
                new CreateMemberFromLead.Address("5 Lake Rd", null, "Kandy", null),
                "NIC", nic, null,
                List.of(new CreateMemberFromLead.EmergencyContact(
                        "Nirmala Jayasuriya", "Mother", "+94770001113", null)));
    }
}
