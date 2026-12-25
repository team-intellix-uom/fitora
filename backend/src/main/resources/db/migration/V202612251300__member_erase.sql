-- Module 4, Member Records: erasing an archived member's personal data (docs/api/members.md).
-- The row, its id and its member number stay, because other modules' history refers to them.

ALTER TABLE member
    ADD COLUMN erased_at TIMESTAMPTZ,
    -- The OWNER who erased it. No foreign key, as for portal_user_id.
    ADD COLUMN erased_by UUID,
    ALTER COLUMN date_of_birth DROP NOT NULL,
    ALTER COLUMN phone DROP NOT NULL,
    ALTER COLUMN address_line1 DROP NOT NULL,
    ALTER COLUMN address_city DROP NOT NULL,
    ALTER COLUMN id_type DROP NOT NULL,
    ALTER COLUMN id_number DROP NOT NULL,
    DROP CONSTRAINT ck_member_status,
    ADD CONSTRAINT ck_member_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED', 'ERASED')),
    -- An erased member has no personal data; every other member still has the required fields.
    -- (ux_member_tenant_id_number ignores erased members: their id_number is null.)
    ADD CONSTRAINT ck_member_erased CHECK (
        CASE WHEN status = 'ERASED' THEN
            erased_at IS NOT NULL AND erased_by IS NOT NULL
            AND num_nonnulls(preferred_name, date_of_birth, phone, email, address_line1,
                address_line2, address_city, address_postal_code, id_type, id_number, photo_key,
                archive_reason, assigned_trainer_id, portal_user_id) = 0
        ELSE
            erased_at IS NULL AND erased_by IS NULL
            AND num_nulls(date_of_birth, phone, address_line1, address_city, id_type,
                id_number) = 0
        END);
