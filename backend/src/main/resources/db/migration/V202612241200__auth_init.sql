-- Module 3, Auth & Access: gym users, platform admins and refresh tokens (docs/api/auth.md).
-- Schema only: demo accounts come from DevUserSeeder (profile "dev"), never from a migration.

CREATE TABLE users (
    id                 UUID PRIMARY KEY,
    tenant_id          UUID         NOT NULL REFERENCES tenant (id),
    -- Stored lower case.
    email              VARCHAR(254) NOT NULL,
    full_name          VARCHAR(120) NOT NULL,
    phone              VARCHAR(16),
    role               VARCHAR(20)  NOT NULL,
    -- Empty: every branch (OWNER) or not applicable (MEMBER).
    allowed_branch_ids UUID[]       NOT NULL DEFAULT '{}',
    -- The member record of a MEMBER user.
    member_id          UUID,
    password_hash      VARCHAR(100) NOT NULL,
    enabled            BOOLEAN      NOT NULL DEFAULT TRUE,
    email_verified     BOOLEAN      NOT NULL DEFAULT FALSE,
    failed_login_count INT          NOT NULL DEFAULT 0,
    locked_until       TIMESTAMPTZ,
    last_login_at      TIMESTAMPTZ,
    created_at         TIMESTAMPTZ  NOT NULL,
    updated_at         TIMESTAMPTZ  NOT NULL,
    version            BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_users_tenant_email UNIQUE (tenant_id, email),
    CONSTRAINT ck_users_email_lower CHECK (email = lower(email)),
    CONSTRAINT ck_users_role
        CHECK (role IN ('OWNER', 'RECEPTIONIST', 'TRAINER', 'FINANCE', 'MEMBER')),
    -- An empty list reads as "all branches", so other staff must always have one.
    CONSTRAINT ck_users_staff_branches
        CHECK (role IN ('OWNER', 'MEMBER') OR cardinality(allowed_branch_ids) > 0),
    CONSTRAINT ck_users_member CHECK ((role = 'MEMBER') = (member_id IS NOT NULL))
);

-- Super admins. A platform table: not tenant-scoped.
CREATE TABLE platform_users (
    id                 UUID PRIMARY KEY,
    -- Stored lower case.
    email              VARCHAR(254) NOT NULL,
    full_name          VARCHAR(120) NOT NULL,
    phone              VARCHAR(16),
    password_hash      VARCHAR(100) NOT NULL,
    enabled            BOOLEAN      NOT NULL DEFAULT TRUE,
    email_verified     BOOLEAN      NOT NULL DEFAULT FALSE,
    failed_login_count INT          NOT NULL DEFAULT 0,
    locked_until       TIMESTAMPTZ,
    last_login_at      TIMESTAMPTZ,
    created_at         TIMESTAMPTZ  NOT NULL,
    updated_at         TIMESTAMPTZ  NOT NULL,
    version            BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_platform_users_email UNIQUE (email),
    CONSTRAINT ck_platform_users_email_lower CHECK (email = lower(email))
);

-- One row per refresh token ever handed out; a rotated token keeps its row so reuse is noticed.
-- Belongs to a gym user (with the gym) or to a platform admin (without one).
CREATE TABLE refresh_tokens (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- One sign-in: every token rotated from it shares the family.
    family_id        UUID        NOT NULL,
    tenant_id        UUID        REFERENCES tenant (id),
    user_id          UUID        REFERENCES users (id) ON DELETE CASCADE,
    platform_user_id UUID        REFERENCES platform_users (id) ON DELETE CASCADE,
    -- SHA-256, hex. The token itself is never stored.
    token_hash       CHAR(64)    NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL,
    expires_at       TIMESTAMPTZ NOT NULL,
    -- When it was exchanged for the next one.
    used_at          TIMESTAMPTZ,
    revoked_at       TIMESTAMPTZ,
    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash),
    CONSTRAINT ck_refresh_tokens_owner CHECK (
        (user_id IS NOT NULL AND tenant_id IS NOT NULL AND platform_user_id IS NULL)
        OR (user_id IS NULL AND tenant_id IS NULL AND platform_user_id IS NOT NULL))
);

CREATE INDEX ix_refresh_tokens_family ON refresh_tokens (family_id);
CREATE INDEX ix_refresh_tokens_tenant ON refresh_tokens (tenant_id);
CREATE INDEX ix_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX ix_refresh_tokens_platform_user ON refresh_tokens (platform_user_id);
CREATE INDEX ix_refresh_tokens_expires ON refresh_tokens (expires_at);
