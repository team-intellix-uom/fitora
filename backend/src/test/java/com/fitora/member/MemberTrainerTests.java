package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberValidationException.FieldProblem;
import com.fitora.member.support.MemberTrainerDirectory;

/** {@code PUT /api/v1/members/{id}/trainer}. Staff users don't exist yet, so eligibility is mocked. */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberTrainerTests extends MemberApiTestBase {

    static final UUID TRAINER = UUID.fromString("00000000-0000-0000-0000-0000000000c1");
    static final UUID OTHER_BRANCH_TRAINER = UUID.fromString("00000000-0000-0000-0000-0000000000c2");

    @MockitoBean
    MemberTrainerDirectory trainers;

    @Autowired
    MemberApi memberApi;

    @BeforeEach
    void eligibleTrainer() {
        when(trainers.isEligible(any(), any(), any())).thenReturn(false);
        when(trainers.isEligible(ATLAS, TRAINER, MAIN_BRANCH))
                .thenReturn(true);
        when(trainers.trainerName(eq(TRAINER))).thenReturn("Saman Kumara");
    }

    @Test
    void assignsAndUnassignsATrainer() {
        String id = registered(validRegisterBody()).get("id").asText();

        ResponseEntity<JsonNode> assigned = put(trainerPath(id), Map.of("trainerId", TRAINER));

        assertThat(assigned.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(assigned.getBody().get("assignedTrainerId").asText()).isEqualTo(TRAINER.toString());
        assertThat(assigned.getBody().get("assignedTrainerName").asText()).isEqualTo("Saman Kumara");
        assertThat(get(MEMBERS + "/" + id).getBody().get("assignedTrainerId").asText())
                .isEqualTo(TRAINER.toString());

        Map<String, Object> unassign = new HashMap<>();
        unassign.put("trainerId", null);
        ResponseEntity<JsonNode> unassigned = put(trainerPath(id), unassign);

        assertThat(unassigned.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(unassigned.getBody().get("assignedTrainerId").isNull()).isTrue();
        assertThat(unassigned.getBody().get("assignedTrainerName").isNull()).isTrue();
    }

    @Test
    void refusesAnIneligibleTrainer() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(put(trainerPath(id), Map.of("trainerId", OTHER_BRANCH_TRAINER)),
                HttpStatus.UNPROCESSABLE_ENTITY, "TRAINER_NOT_ELIGIBLE");

        assertThat(fieldErrors(problem)).containsExactly("trainerId:TRAINER_NOT_ELIGIBLE");
        assertThat(get(MEMBERS + "/" + id).getBody().get("assignedTrainerId").isNull()).isTrue();
    }

    @Test
    void theMemberApiRefusesAnIneligibleTrainerToo() {
        UUID id = UUID.fromString(registered(validRegisterBody()).get("id").asText());

        assertThatThrownBy(() -> memberApi.assignTrainer(id, OTHER_BRANCH_TRAINER))
                .isInstanceOfSatisfying(MemberRuleException.class, e -> {
                    assertThat(e.getCode()).isEqualTo("TRAINER_NOT_ELIGIBLE");
                    assertThat(e.getFieldProblems()).extracting(FieldProblem::field)
                            .containsExactly("trainerId");
                });
        assertThat(memberApi.assignTrainer(id, TRAINER).assignedTrainerId()).isEqualTo(TRAINER);
    }

    @Test
    void checksEligibilityAgainstTheHomeBranch() {
        Map<String, Object> body = validRegisterBody();
        body.put("homeBranchId", OTHER_BRANCH.toString());
        String id = registered(body).get("id").asText();

        assertProblem(put(trainerPath(id), Map.of("trainerId", TRAINER)),
                HttpStatus.UNPROCESSABLE_ENTITY, "TRAINER_NOT_ELIGIBLE");
    }

    @Test
    void rejectsAMalformedTrainerId() {
        String id = registered(validRegisterBody()).get("id").asText();

        JsonNode problem = assertProblem(put(trainerPath(id), Map.of("trainerId", "not-a-uuid")),
                HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");

        assertThat(fieldErrors(problem)).containsExactly("trainerId:INVALID_FORMAT");
    }

    @Test
    void refusesAnArchivedMember() {
        String id = registered(validRegisterBody()).get("id").asText();
        post(MEMBERS + "/" + id + "/archive", null);

        assertProblem(put(trainerPath(id), Map.of("trainerId", TRAINER)),
                HttpStatus.UNPROCESSABLE_ENTITY, "MEMBER_ARCHIVED");
    }

    @Test
    void anUnknownMemberIsNotFound() {
        assertProblem(put(trainerPath(UUID.randomUUID().toString()), Map.of("trainerId", TRAINER)),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
    }

    @Test
    void anotherTenantsMemberIsNotFound() {
        String id = registered(validRegisterBody()).get("id").asText();

        assertProblem(asPulse(HttpMethod.PUT, trainerPath(id), Map.of("trainerId", TRAINER)),
                HttpStatus.NOT_FOUND, "MEMBER_NOT_FOUND");
        assertThat(get(MEMBERS + "/" + id).getBody().get("assignedTrainerId").isNull()).isTrue();
    }

    private static String trainerPath(String id) {
        return MEMBERS + "/" + id + "/trainer";
    }
}
