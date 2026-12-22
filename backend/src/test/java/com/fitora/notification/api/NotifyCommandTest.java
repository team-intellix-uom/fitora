package com.fitora.notification.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class NotifyCommandTest {

    private static final UUID USER = UUID.randomUUID();

    @Test
    void acceptsAValidCommandWithoutLinkOrDedupeKey() {
        NotifyCommand command = new NotifyCommand(USER, NotificationType.GENERAL, "Welcome",
                "Your account is ready.", null, null);
        assertThat(command.recipientUserId()).isEqualTo(USER);
        assertThat(command.link()).isNull();
        assertThat(command.dedupeKey()).isNull();
    }

    @Test
    void acceptsLinkAndDedupeKey() {
        NotifyCommand command = new NotifyCommand(USER, NotificationType.CLASS_CANCELLED,
                "Class cancelled", "Your yoga class was cancelled.", "/me/classes",
                "class-cancelled:abc:def");
        assertThat(command.link()).isEqualTo("/me/classes");
        assertThat(command.dedupeKey()).isEqualTo("class-cancelled:abc:def");
    }

    @Test
    void rejectsAMissingRecipient() {
        assertThatThrownBy(() -> new NotifyCommand(null, NotificationType.GENERAL, "Title", "Body",
                null, null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingType() {
        assertThatThrownBy(() -> new NotifyCommand(USER, null, "Title", "Body", null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingOrBlankTitle() {
        assertThatThrownBy(() -> new NotifyCommand(USER, NotificationType.GENERAL, null, "Body",
                null, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new NotifyCommand(USER, NotificationType.GENERAL, "  ", "Body",
                null, null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsAMissingOrBlankBody() {
        assertThatThrownBy(() -> new NotifyCommand(USER, NotificationType.GENERAL, "Title", null,
                null, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new NotifyCommand(USER, NotificationType.GENERAL, "Title", "",
                null, null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsABlankDedupeKey() {
        assertThatThrownBy(() -> new NotifyCommand(USER, NotificationType.GENERAL, "Title", "Body",
                null, " ")).isInstanceOf(IllegalArgumentException.class);
    }
}
