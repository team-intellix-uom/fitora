package com.fitora.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

import com.fitora.notification.api.NotificationType;
import com.fitora.notification.api.NotifyCommand;

@ExtendWith(OutputCaptureExtension.class)
class LoggingNotificationApiTest {

    private final LoggingNotificationApi api = new LoggingNotificationApi();

    @Test
    void logsTheRecipientTypeAndTitle(CapturedOutput output) {
        UUID user = UUID.randomUUID();
        api.notify(new NotifyCommand(user, NotificationType.WAITLIST_PROMOTED, "You got a place",
                "Your waitlisted class booking is confirmed.", "/me/classes",
                "waitlist-promoted:1"));
        assertThat(output).contains(
                "Notification to user " + user + ": WAITLIST_PROMOTED You got a place");
    }

    @Test
    void neverThrowsForAValidCommandWithoutLinkOrDedupeKey() {
        assertThatNoException().isThrownBy(() -> api.notify(new NotifyCommand(UUID.randomUUID(),
                NotificationType.GENERAL, "Hello", "Welcome to the gym.", null, null)));
    }

    @Test
    void notifyMemberLogsTheMemberId(CapturedOutput output) {
        UUID member = UUID.randomUUID();
        api.notifyMember(member, NotificationType.CLASS_CANCELLED, "Class cancelled",
                "Your yoga class was cancelled.", null, null);
        assertThat(output).contains(
                "Notification to member " + member + ": CLASS_CANCELLED Class cancelled");
    }

    @Test
    void notifyMemberRejectsMissingArguments() {
        assertThatThrownBy(() -> api.notifyMember(null, NotificationType.GENERAL, "Title", "Body",
                null, null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> api.notifyMember(UUID.randomUUID(), NotificationType.GENERAL, " ",
                "Body", null, null)).isInstanceOf(IllegalArgumentException.class);
    }
}
