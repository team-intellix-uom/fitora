-- Module 4, Member Records: staff notes on a member (docs/api/members.md#notes--idnotes).
-- Every table carries tenant_id; every query filters by it.

CREATE TABLE member_note (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   UUID          NOT NULL,
    member_id   UUID          NOT NULL REFERENCES member (id) ON DELETE CASCADE,
    body        VARCHAR(2000) NOT NULL,
    pinned      BOOLEAN       NOT NULL DEFAULT FALSE,
    -- Staff user who wrote the note. No FK yet: staff users come with the auth module.
    author_id   UUID          NOT NULL,
    -- The author's name when the note was written, so the list needs no lookup in another module.
    author_name VARCHAR(120)  NOT NULL,
    created_at  TIMESTAMPTZ   NOT NULL,
    updated_at  TIMESTAMPTZ   NOT NULL,
    version     BIGINT        NOT NULL DEFAULT 0
);

-- The list order: pinned first, then newest first.
CREATE INDEX ix_member_note_member ON member_note (tenant_id, member_id, pinned DESC, created_at DESC);
