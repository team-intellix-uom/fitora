package com.fitora.member.domain;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * A staff note on a member (OWNER and RECEPTIONIST only). At most five notes of a member are
 * pinned; the service enforces that. Note text is never copied into the audit log.
 */
@Entity
@Table(name = "member_note")
public class MemberNote {

    /** Pinned notes per member (docs/api/members.md). */
    public static final int PIN_LIMIT = 5;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO(F4): extend TenantScopedEntity once the tenant core is merged.
    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    @Column(name = "member_id", nullable = false, updatable = false)
    private UUID memberId;

    @Column(nullable = false, length = 2000)
    private String body;

    @Column(nullable = false)
    private boolean pinned;

    @Column(name = "author_id", nullable = false, updatable = false)
    private UUID authorId;

    @Column(name = "author_name", nullable = false, updatable = false, length = 120)
    private String authorName;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private long version;

    protected MemberNote() {
    }

    public MemberNote(Member member, String body, boolean pinned, UUID authorId, String authorName,
            Instant now) {
        this.tenantId = member.getTenantId();
        this.memberId = member.getId();
        this.body = body;
        this.pinned = pinned;
        this.authorId = authorId;
        this.authorName = authorName;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void changeBody(String newBody, Instant now) {
        if (!newBody.equals(body)) {
            this.body = newBody;
            this.updatedAt = now;
        }
    }

    public void changePinned(boolean newPinned, Instant now) {
        if (newPinned != pinned) {
            this.pinned = newPinned;
            this.updatedAt = now;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public UUID getMemberId() {
        return memberId;
    }

    public String getBody() {
        return body;
    }

    public boolean isPinned() {
        return pinned;
    }

    public UUID getAuthorId() {
        return authorId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
