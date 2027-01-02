-- Separate, synchronised storage for custom planning periods.
CREATE TABLE IF NOT EXISTS planning_periods_by_user (
  owner_id TEXT NOT NULL,
  period_id TEXT NOT NULL,
  period_type TEXT NOT NULL CHECK (period_type IN ('astreinte', 'divers1', 'divers2')),
  name TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, period_id),
  CHECK (end_date >= start_date)
);
