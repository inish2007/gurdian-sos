-- ==============================================================================
-- AI Guardian — Medication Schedules & Dose Events Migration
-- Version: 002_medications
-- Target: PostgreSQL / Compatible RDBMS
-- ==============================================================================

-- 1. Medication Schedules
CREATE TABLE IF NOT EXISTS medications (
  id TEXT PRIMARY KEY, -- med_...
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  times JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. ["08:00", "20:00"]
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  critical BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Medication Dose Events
CREATE TABLE IF NOT EXISTS medication_doses (
  id TEXT PRIMARY KEY, -- dos_...
  schedule_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('TAKEN', 'MISSED', 'SKIPPED', 'PENDING')),
  responded_at TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'expo', 'voice')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_medications_user ON medications (user_id, active);
CREATE INDEX IF NOT EXISTS idx_medication_doses_schedule ON medication_doses (schedule_id, scheduled_for DESC);
CREATE INDEX IF NOT EXISTS idx_medication_doses_user ON medication_doses (user_id, scheduled_for DESC);
