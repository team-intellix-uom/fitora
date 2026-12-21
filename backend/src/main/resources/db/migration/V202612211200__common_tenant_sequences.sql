-- Readable numbers per tenant (MEM-000001, INV-2026-000001, RCPT-2026-000001), handed out by
-- SequenceService. One row per tenant, prefix and period; the row is locked with
-- SELECT ... FOR UPDATE while the next number is taken.
CREATE TABLE tenant_sequences (
    tenant_id  UUID        NOT NULL,
    -- e.g. MEM, INV, RCPT
    prefix     VARCHAR(10) NOT NULL,
    -- business year (Asia/Colombo) for yearly prefixes, 0 for prefixes that never restart
    period     INT         NOT NULL,
    -- the last number handed out; the first one is 1
    last_value BIGINT      NOT NULL,
    CONSTRAINT pk_tenant_sequences PRIMARY KEY (tenant_id, prefix, period),
    CONSTRAINT ck_tenant_sequences_last_value CHECK (last_value >= 0)
);
