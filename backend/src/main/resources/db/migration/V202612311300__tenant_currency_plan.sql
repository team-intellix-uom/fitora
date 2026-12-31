-- Module 1, Tenant & Branch: a gym's currency (SRS FR-TEN-02) and plan changes in the status
-- history (SRS FR-TEN-08). docs/api/tenant.md.

-- ISO 4217 code of the gym's money. Existing gyms become LKR.
ALTER TABLE tenant
    ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'LKR';
ALTER TABLE tenant
    ADD CONSTRAINT ck_tenant_currency CHECK (currency IN ('LKR', 'USD', 'EUR', 'GBP', 'INR'));

-- A CHANGE_PLAN row keeps the status (from_status = to_status) and records the plans.
ALTER TABLE tenant_status_history
    ADD COLUMN from_plan VARCHAR(20),
    ADD COLUMN to_plan   VARCHAR(20);

ALTER TABLE tenant_status_history
    DROP CONSTRAINT ck_tenant_status_history_action;
ALTER TABLE tenant_status_history
    ADD CONSTRAINT ck_tenant_status_history_action
        CHECK (action IN ('REGISTER', 'ACTIVATE', 'SUSPEND', 'CANCEL', 'CHANGE_PLAN'));
ALTER TABLE tenant_status_history
    ADD CONSTRAINT ck_tenant_status_history_from_plan
        CHECK (from_plan IN ('BASIC', 'STANDARD', 'PREMIUM'));
ALTER TABLE tenant_status_history
    ADD CONSTRAINT ck_tenant_status_history_to_plan
        CHECK (to_plan IN ('BASIC', 'STANDARD', 'PREMIUM'));
-- Plans are set on CHANGE_PLAN rows only, and such a row never changes the status.
ALTER TABLE tenant_status_history
    ADD CONSTRAINT ck_tenant_status_history_plan_change
        CHECK (CASE WHEN action = 'CHANGE_PLAN'
                    THEN from_plan IS NOT NULL AND to_plan IS NOT NULL
                         AND from_status IS NOT NULL AND from_status = to_status
                    ELSE from_plan IS NULL AND to_plan IS NULL
               END);
