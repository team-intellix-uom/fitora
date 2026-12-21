package com.fitora.notification.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class ReminderMessageTest {

    private static final UUID USER = UUID.randomUUID();
    private static final UUID MEMBER = UUID.randomUUID();
    private static final NotificationType TYPE = NotificationType.MEMBERSHIP_EXPIRING;

    @Test
    void toUserSetsOnlyTheUser() {
        ReminderMessage message = ReminderMessage.toUser(USER, NotificationType.LEAD_FOLLOW_UP_DUE,
                "Follow-up due", "Call Nimal today.", null, "lead-follow-up:1");
        assertThat(message.recipientUserId()).isEqualTo(USER);
        assertThat(message.memberId()).isNull();
        assertThat(message.link()).isNull();
    }

    @Test
    void toMemberSetsOnlyTheMember() {
        ReminderMessage message = ReminderMessage.toMember(MEMBER, TYPE, "Membership expiring",
                "Your membership ends in 7 days.", "/me/membership", "membership-expiry:1:7");
        assertThat(message.memberId()).isEqualTo(MEMBER);
        assertThat(message.recipientUserId()).isNull();
        assertThat(message.dedupeKey()).isEqualTo("membership-expiry:1:7");
    }

    @Test
    void rejectsBothRecipients() {
        assertThatThrownBy(() -> new ReminderMessage(USER, MEMBER, TYPE, "Title", "Body", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsNoRecipient() {
        assertThatThrownBy(() -> new ReminderMessage(null, null, TYPE, "Title", "Body", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingOrBlankDedupeKey() {
        assertThatThrownBy(() -> ReminderMessage.toMember(MEMBER, TYPE, "Title", "Body", null,
                null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ReminderMessage.toMember(MEMBER, TYPE, "Title", "Body", null,
                "  ")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingType() {
        assertThatThrownBy(() -> ReminderMessage.toMember(MEMBER, null, "Title", "Body", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingOrBlankTitle() {
        assertThatThrownBy(() -> ReminderMessage.toMember(MEMBER, TYPE, null, "Body", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ReminderMessage.toMember(MEMBER, TYPE, " ", "Body", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingOrBlankBody() {
        assertThatThrownBy(() -> ReminderMessage.toUser(USER, TYPE, "Title", null, null,
                "key")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ReminderMessage.toUser(USER, TYPE, "Title", "", null,
                "key")).isInstanceOf(IllegalArgumentException.class);
    }
}
