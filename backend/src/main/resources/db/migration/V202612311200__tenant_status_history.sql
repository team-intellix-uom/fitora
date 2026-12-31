-- Module 1, Tenant & Branch: every status change of a gym, with its reason (SRS FR-TEN-05,
-- FR-TEN-07; docs/api/tenant.md#get-platformtenantsidstatus-history). Append-only: one REGISTER
-- row per gym, then one row per status change, written in the same transaction as the change.

CREATE TABLE tenant_status_history (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   UUID         NOT NULL REFERENCES tenant (id),
    action      VARCHAR(20)  NOT NULL,
    -- NULL only for REGISTER.
    from_status VARCHAR(20),
    to_status   VARCHAR(20)  NOT NULL,
    -- NULL only for REGISTER.
    reason      VARCHAR(500),
    -- The acting user's id; NULL until auth provides it.
    changed_by  UUID,
    changed_at  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_tenant_status_history_action
        CHECK (action IN ('REGISTER', 'ACTIVATE', 'SUSPEND', 'CANCEL')),
    CONSTRAINT ck_tenant_status_history_from_status
        CHECK (from_status IN ('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED')),
    CONSTRAINT ck_tenant_status_history_to_status
        CHECK (to_status IN ('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED'))
);

CREATE INDEX ix_tenant_status_history_tenant_changed
    ON tenant_status_history (tenant_id, changed_at DESC);
