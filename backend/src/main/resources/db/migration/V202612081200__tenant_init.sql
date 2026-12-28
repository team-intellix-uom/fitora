-- Module 1, Tenant & Branch: gyms and their branches (docs/api/tenant.md).
-- tenant is a platform table (not tenant-scoped). branch carries tenant_id like every tenant
-- table, and every query filters by it. Schema only: dev demo data comes from DevTenantSeeder
-- (profile "dev"), never from a migration.

CREATE TABLE tenant (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                    VARCHAR(80)  NOT NULL,
    -- Stored lower case; the "Gym ID" users type at sign-in.
    slug                    VARCHAR(40)  NOT NULL,
    contact_phone           VARCHAR(16)  NOT NULL,
    address                 VARCHAR(200) NOT NULL,
    timezone                VARCHAR(64)  NOT NULL,
    plan                    VARCHAR(20)  NOT NULL,
    status                  VARCHAR(20)  NOT NULL,
    -- Owner details as given at registration; the owner's user account belongs to auth.
    owner_full_name         VARCHAR(80)  NOT NULL,
    -- Stored lower case.
    owner_email             VARCHAR(254) NOT NULL,
    owner_phone             VARCHAR(16)  NOT NULL,
    subscription_started_on DATE         NOT NULL,
    trial_ends_on           DATE,
    current_period_ends_on  DATE,
    status_changed_at       TIMESTAMPTZ  NOT NULL,
    -- The last SUSPEND / CANCEL reason.
    status_reason           VARCHAR(500),
    created_at              TIMESTAMPTZ  NOT NULL,
    updated_at              TIMESTAMPTZ  NOT NULL,
    version                 BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_tenant_slug UNIQUE (slug),
    CONSTRAINT uq_tenant_owner_email UNIQUE (owner_email),
    CONSTRAINT ck_tenant_plan CHECK (plan IN ('BASIC', 'STANDARD', 'PREMIUM')),
    CONSTRAINT ck_tenant_status CHECK (status IN ('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED'))
);

-- The platform list: newest first, filtered by status and plan.
CREATE INDEX ix_tenant_created_at ON tenant (created_at DESC, id);
CREATE INDEX ix_tenant_status_plan ON tenant (status, plan);

CREATE TABLE branch (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  UUID         NOT NULL REFERENCES tenant (id),
    name       VARCHAR(80)  NOT NULL,
    -- Stored upper case, unique in the tenant.
    code       VARCHAR(10)  NOT NULL,
    address    VARCHAR(200) NOT NULL,
    phone      VARCHAR(16)  NOT NULL,
    email      VARCHAR(254),
    timezone   VARCHAR(64)  NOT NULL,
    active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ  NOT NULL,
    updated_at TIMESTAMPTZ  NOT NULL,
    version    BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT uq_branch_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX ix_branch_tenant_name ON branch (tenant_id, lower(name));
