package com.fitora.member;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.event.TransactionalEventListener;

import com.fasterxml.jackson.databind.JsonNode;
import com.fitora.member.api.MemberApi;
import com.fitora.member.api.MemberRuleException;
import com.fitora.member.api.MemberSummary;
import com.fitora.member.events.MemberCreatedEvent;

/**
 * {@link MemberCreatedEvent}, seen the way another module would: an after-commit listener. Only
 * committed registrations are announced.
 */
@EnabledIf("com.fitora.member.MemberApiTestBase#databaseAvailable")
class MemberCreatedEventTests extends MemberApiTestBase {

    /** A test configuration is itself a bean, so it can listen. */
    @TestConfiguration
    static class Listener {

        final List<MemberCreatedEvent> received = new CopyOnWriteArrayList<>();

        @TransactionalEventListener
        void on(MemberCreatedEvent event) {
            received.add(event);
        }
    }

    @Autowired
    Listener listener;

    @Autowired
    MemberApi api;

    @BeforeEach
    void clearEvents() {
        listener.received.clear();
    }

    @Test
    void registeringAtTheDeskPublishesOneEvent() {
        JsonNode member = registered(validRegisterBody());

        assertThat(listener.received).singleElement().satisfies(event -> {
            assertThat(event.memberId()).hasToString(member.get("id").asText());
            assertThat(event.tenantId()).isEqualTo(ATLAS);
            assertThat(event.memberNumber()).isEqualTo("MEM-000001");
            assertThat(event.homeBranchId()).isEqualTo(MAIN_BRANCH);
            assertThat(event.leadId()).isNull();
            assertThat(event.occurredAt()).isEqualTo(Instant.parse(member.get("createdAt").asText()));
        });
    }

    @Test
    void creatingFromALeadCarriesTheLeadId() {
        MemberSummary created = api.createFromLead(MemberApiTests.lead("199512345678"));

        assertThat(listener.received).singleElement().satisfies(event -> {
            assertThat(event.memberId()).isEqualTo(created.id());
            assertThat(event.leadId()).isEqualTo(UUID.fromString("00000000-0000-0000-0000-0000000000d1"));
        });
    }

    @Test
    void aFailedRegistrationPublishesNothing() {
        Map<String, Object> body = validRegisterBody();
        registered(body);
        listener.received.clear();

        assertProblem(register(body), HttpStatus.CONFLICT, "ID_NUMBER_ALREADY_EXISTS");
        Map<String, Object> invalid = validRegisterBody();
        invalid.put("firstName", "");
        assertProblem(register(invalid), HttpStatus.BAD_REQUEST, "VALIDATION_FAILED");
        api.createFromLead(MemberApiTests.lead("199512345678"));
        listener.received.clear();
        assertThatThrownBy(() -> api.createFromLead(MemberApiTests.lead("199512345678")))
                .isInstanceOf(MemberRuleException.class);

        assertThat(listener.received).isEmpty();
    }

    @Test
    void otherWritesPublishNothing() {
        String id = registered(validRegisterBody()).get("id").asText();
        listener.received.clear();

        post(MEMBERS + "/" + id + "/qr-token", null);
        post(MEMBERS + "/" + id + "/archive", null);
        post(MEMBERS + "/" + id + "/restore", null);

        assertThat(listener.received).isEmpty();
    }
}
