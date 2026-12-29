-- Safe, additive migration for separate planning spaces.
-- Existing data is copied to the "principal" space and the original table is untouched.
CREATE TABLE IF NOT EXISTS planning_days_by_user (
  owner_id TEXT NOT NULL,
  day_date DATE NOT NULL,
  code TEXT NOT NULL,
  custom_title TEXT NOT NULL DEFAULT '',
  time TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, day_date)
);

INSERT INTO planning_days_by_user
  (owner_id, day_date, code, custom_title, time, updated_at)
SELECT
  'principal',
  day_date,
  code,
  COALESCE(custom_title, ''),
  COALESCE(time, ''),
  COALESCE(updated_at, NOW())
FROM planning_days
ON CONFLICT (owner_id, day_date)
DO UPDATE SET
  code = EXCLUDED.code,
  custom_title = EXCLUDED.custom_title,
  time = EXCLUDED.time,
  updated_at = EXCLUDED.updated_at;
