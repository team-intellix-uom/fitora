-- Module 4, Member Records: members, their emergency contacts and health warnings.
-- Contract: docs/api/members.md. Every table carries tenant_id; every query filters by it.

CREATE TABLE member (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id           UUID         NOT NULL,
    -- Per-tenant running number behind member_number (MEM-000001); never reused.
    member_seq          INTEGER      NOT NULL,
    member_number       VARCHAR(10)  NOT NULL,
    first_name          VARCHAR(60)  NOT NULL,
    last_name           VARCHAR(60)  NOT NULL,
    preferred_name      VARCHAR(60),
    gender              VARCHAR(20)  NOT NULL,
    date_of_birth       DATE         NOT NULL,
    phone               VARCHAR(16)  NOT NULL,
    email               VARCHAR(254),
    address_line1       VARCHAR(120) NOT NULL,
    address_line2       VARCHAR(120),
    address_city        VARCHAR(120) NOT NULL,
    address_postal_code VARCHAR(20),
    id_type             VARCHAR(20)  NOT NULL,
    id_number           VARCHAR(20)  NOT NULL,
    -- Checked through BranchApi, not a foreign key (as in crm_init).
    home_branch_id      UUID         NOT NULL,
    assigned_trainer_id UUID,
    photo_key           VARCHAR(255),
    qr_token            VARCHAR(64)  NOT NULL,
    portal_access       VARCHAR(16)  NOT NULL DEFAULT 'NONE',
    status              VARCHAR(16)  NOT NULL,
    joined_on           DATE         NOT NULL,
    archived_at         TIMESTAMPTZ,
    archive_reason      VARCHAR(500),
    created_at          TIMESTAMPTZ  NOT NULL,
    updated_at          TIMESTAMPTZ  NOT NULL,
    version             BIGINT       NOT NULL DEFAULT 0,

    CONSTRAINT uq_member_tenant_number UNIQUE (tenant_id, member_number),
    CONSTRAINT uq_member_tenant_seq UNIQUE (tenant_id, member_seq),
    CONSTRAINT uq_member_qr_token UNIQUE (qr_token),
    CONSTRAINT ck_member_gender CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
    CONSTRAINT ck_member_id_type CHECK (id_type IN ('NIC', 'PASSPORT', 'DRIVING_LICENCE')),
    CONSTRAINT ck_member_portal_access CHECK (portal_access IN ('NONE', 'INVITED', 'ACTIVE')),
    CONSTRAINT ck_member_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'))
);

-- One non-archived member per ID document in a tenant (an archived member's ID may be re-registered;
-- restoring it then fails with 409 ID_NUMBER_ALREADY_EXISTS).
CREATE UNIQUE INDEX ux_member_tenant_id_number
    ON member (tenant_id, id_type, id_number)
    WHERE status <> 'ARCHIVED';

CREATE INDEX ix_member_tenant_branch_status ON member (tenant_id, home_branch_id, status);
CREATE INDEX ix_member_tenant_created_at ON member (tenant_id, created_at);

CREATE TABLE member_emergency_contact (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       UUID        NOT NULL,
    member_id       UUID        NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    name            VARCHAR(60) NOT NULL,
    relationship    VARCHAR(60) NOT NULL,
    phone           VARCHAR(16) NOT NULL,
    alternate_phone VARCHAR(16),
    position        INTEGER     NOT NULL
);

CREATE INDEX ix_member_emergency_contact_member ON member_emergency_contact (tenant_id, member_id);

CREATE TABLE member_health_warning (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  UUID          NOT NULL,
    member_id  UUID          NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    condition  VARCHAR(120)  NOT NULL,
    severity   VARCHAR(10)   NOT NULL,
    notes      VARCHAR(1000),
    active     BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ   NOT NULL,
    updated_at TIMESTAMPTZ   NOT NULL,

    CONSTRAINT ck_member_health_warning_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH'))
);

CREATE INDEX ix_member_health_warning_member ON member_health_warning (tenant_id, member_id);
