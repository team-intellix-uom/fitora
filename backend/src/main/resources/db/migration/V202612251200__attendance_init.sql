-- Module 9, Attendance: gym visits and denied check-in attempts (docs/api/attendance.md).
-- Both tables carry tenant_id, and every query filters by it. Branches and members belong to
-- other modules: branch_id and member_id are checked through BranchApi / MemberApi, not with
-- foreign keys (as in the CRM and member migrations). Ids are assigned by the application.

CREATE TABLE attendance_visit (
    id              UUID PRIMARY KEY,
    tenant_id       UUID          NOT NULL,
    branch_id       UUID          NOT NULL,
    member_id       UUID          NOT NULL,
    -- Taken from the member at check-in, for lists, search and CSV without a member lookup.
    member_number   VARCHAR(20)   NOT NULL,
    member_name     VARCHAR(130)  NOT NULL,
    method          VARCHAR(10)   NOT NULL,
    checked_in_at   TIMESTAMPTZ   NOT NULL,
    -- Null while the member is in the gym; 23:59:59 local when closed after midnight.
    checked_out_at  TIMESTAMPTZ,
    -- Staff user; null until auth (F5).
    checked_in_by   UUID,
    created_at      TIMESTAMPTZ   NOT NULL,
    version         BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT ck_attendance_visit_method CHECK (method IN ('QR', 'MANUAL')),
    CONSTRAINT ck_attendance_visit_out_after_in
        CHECK (checked_out_at IS NULL OR checked_out_at >= checked_in_at)
);

-- One open visit per member and branch (409 ALREADY_CHECKED_IN), also under concurrent check-ins.
CREATE UNIQUE INDEX ux_attendance_visit_open ON attendance_visit (tenant_id, member_id, branch_id)
    WHERE checked_out_at IS NULL;
-- Today, history, occupancy and the daily summary (by branch and time).
CREATE INDEX ix_attendance_visit_branch_in ON attendance_visit (tenant_id, branch_id, checked_in_at);
-- One member's visits (profile tab, /me/attendance).
CREATE INDEX ix_attendance_visit_member_in ON attendance_visit (tenant_id, member_id, checked_in_at);

CREATE TABLE attendance_denied_attempt (
    id              UUID PRIMARY KEY,
    tenant_id       UUID          NOT NULL,
    branch_id       UUID          NOT NULL,
    member_id       UUID          NOT NULL,
    member_number   VARCHAR(20)   NOT NULL,
    member_name     VARCHAR(130)  NOT NULL,
    reason_code     VARCHAR(30)   NOT NULL,
    method          VARCHAR(10)   NOT NULL,
    attempted_at    TIMESTAMPTZ   NOT NULL,
    -- Staff user; null until auth (F5).
    attempted_by    UUID,
    CONSTRAINT ck_attendance_denied_method CHECK (method IN ('QR', 'MANUAL')),
    CONSTRAINT ck_attendance_denied_reason CHECK (reason_code IN ('NO_MEMBERSHIP', 'NOT_STARTED',
        'EXPIRED', 'FROZEN', 'CANCELLED', 'BRANCH_NOT_ALLOWED', 'OUTSIDE_ALLOWED_TIME',
        'MEMBER_ARCHIVED'))
);

-- deniedAttempts of the daily summary.
CREATE INDEX ix_attendance_denied_branch_at
    ON attendance_denied_attempt (tenant_id, branch_id, attempted_at);
