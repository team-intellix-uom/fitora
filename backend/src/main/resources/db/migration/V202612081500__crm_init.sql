-- Module 2, CRM: leads and their follow-ups (docs/api/crm.md).
-- Both tables carry tenant_id, and every query filters by it. Branches and members belong to
-- other modules: branch_id and converted_member_id are checked through BranchApi / MemberApi,
-- not with foreign keys (as in the member migrations). Ids are assigned by the application.

CREATE TABLE lead (
    id                      UUID PRIMARY KEY,
    tenant_id               UUID          NOT NULL,
    branch_id               UUID          NOT NULL,
    first_name              VARCHAR(60)   NOT NULL,
    last_name               VARCHAR(60),
    -- E.164.
    phone                   VARCHAR(16)   NOT NULL,
    -- Stored lower case.
    email                   VARCHAR(254),
    source                  VARCHAR(20)   NOT NULL,
    source_detail           VARCHAR(120),
    interest                VARCHAR(200),
    notes                   VARCHAR(1000),
    status                  VARCHAR(20)   NOT NULL,
    -- Set while LOST.
    lost_reason             VARCHAR(500),
    status_changed_at       TIMESTAMPTZ   NOT NULL,
    -- Kept by the service from lead_followup: latest DONE / earliest SCHEDULED.
    last_contacted_at       TIMESTAMPTZ,
    next_followup_at        TIMESTAMPTZ,
    -- Set when CONVERTED (from MemberCreatedEvent).
    converted_member_id     UUID,
    converted_member_number VARCHAR(20),
    converted_at            TIMESTAMPTZ,
    -- Staff user; null until auth (F5).
    created_by              UUID,
    created_at              TIMESTAMPTZ   NOT NULL,
    updated_at              TIMESTAMPTZ   NOT NULL,
    version                 BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_lead_status
        CHECK (status IN ('NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST')),
    CONSTRAINT ck_lead_source
        CHECK (source IN ('WALK_IN', 'PHONE', 'WEBSITE', 'SOCIAL_MEDIA', 'REFERRAL', 'OTHER')),
    CONSTRAINT ck_lead_converted
        CHECK ((status = 'CONVERTED') = (converted_member_id IS NOT NULL)),
    CONSTRAINT ck_lead_lost_reason
        CHECK (status <> 'LOST' OR lost_reason IS NOT NULL)
);

-- One open lead per phone in a tenant (409 LEAD_PHONE_EXISTS); LOST and CONVERTED leads don't count.
CREATE UNIQUE INDEX ux_lead_tenant_open_phone ON lead (tenant_id, phone)
    WHERE status IN ('NEW', 'CONTACTED', 'TRIAL');
-- A member is converted from at most one lead.
CREATE UNIQUE INDEX ux_lead_tenant_converted_member ON lead (tenant_id, converted_member_id)
    WHERE converted_member_id IS NOT NULL;
-- The list (by branch and status) and the conversion rate (by created_at).
CREATE INDEX ix_lead_tenant_branch_status ON lead (tenant_id, branch_id, status);
CREATE INDEX ix_lead_tenant_created_at ON lead (tenant_id, created_at);

CREATE TABLE lead_followup (
    id            UUID PRIMARY KEY,
    tenant_id     UUID          NOT NULL,
    lead_id       UUID          NOT NULL REFERENCES lead (id) ON DELETE CASCADE,
    channel       VARCHAR(20)   NOT NULL,
    status        VARCHAR(20)   NOT NULL,
    -- SCHEDULED: when; DONE: null if it was logged without a schedule.
    due_at        TIMESTAMPTZ,
    completed_at  TIMESTAMPTZ,
    outcome       VARCHAR(20),
    notes         VARCHAR(1000),
    -- Staff users; null until auth (F5).
    created_by    UUID,
    completed_by  UUID,
    created_at    TIMESTAMPTZ   NOT NULL,
    updated_at    TIMESTAMPTZ   NOT NULL,
    version       BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_lead_followup_channel
        CHECK (channel IN ('CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'VISIT', 'OTHER')),
    CONSTRAINT ck_lead_followup_status
        CHECK (status IN ('SCHEDULED', 'DONE', 'CANCELLED')),
    CONSTRAINT ck_lead_followup_outcome
        CHECK (outcome IS NULL OR outcome IN ('REACHED', 'NO_ANSWER', 'LEFT_MESSAGE', 'WRONG_NUMBER')),
    CONSTRAINT ck_lead_followup_scheduled
        CHECK (status <> 'SCHEDULED' OR due_at IS NOT NULL),
    CONSTRAINT ck_lead_followup_done
        CHECK (status <> 'DONE' OR (completed_at IS NOT NULL AND outcome IS NOT NULL))
);

CREATE INDEX ix_lead_followup_lead ON lead_followup (lead_id);
-- The work queue and the followups_due metric.
CREATE INDEX ix_lead_followup_tenant_due ON lead_followup (tenant_id, due_at)
    WHERE status = 'SCHEDULED';
