-- Baseline for the Fitora schema. Modules add their own tables in later migrations:
-- V<yyyyMMddHHmm>__<module>_<description>.sql (never edit a merged migration).

-- gen_random_uuid() for UUID primary keys.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
