package com.fitora.notification.service;

import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fitora.notification.api.NotificationApi;
import com.fitora.notification.api.NotificationType;
import com.fitora.notification.api.NotifyCommand;

/**
 * Temporary {@link NotificationApi} that only writes a log line, so other modules can inject and
 * call the contract now. Replaced in M5-3 by the stored, deduplicated in-app version. It must stay
 * the only {@code NotificationApi} bean.
 */
@Service
public class LoggingNotificationApi implements NotificationApi {

    private static final Logger LOG = LoggerFactory.getLogger(LoggingNotificationApi.class);

    @Override
    public void notify(NotifyCommand command) {
        if (command == null) {
            throw new IllegalArgumentException("command is required");
        }
        // TODO M5-3: store the notification and skip a dedupeKey already delivered.
        LOG.info("Notification to user {}: {} {}", command.recipientUserId(), command.type(),
                command.title());
    }

    @Override
    public void notifyMember(UUID memberId, NotificationType type, String title, String body,
            String link, String dedupeKey) {
        if (memberId == null) {
            throw new IllegalArgumentException("memberId is required");
        }
        if (type == null) {
            throw new IllegalArgumentException("type is required");
        }
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title is required");
        }
        if (body == null || body.isBlank()) {
            throw new IllegalArgumentException("body is required");
        }
        if (dedupeKey != null && dedupeKey.isBlank()) {
            throw new IllegalArgumentException("dedupeKey must be null or not blank");
        }
        // TODO M5-3: resolve the member's portal user through MemberApi (skip when there is none),
        // then deliver as notify(...).
        LOG.info("Notification to member {}: {} {}", memberId, type, title);
    }
}
