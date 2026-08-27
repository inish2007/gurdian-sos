-- ==============================================================================
-- AI Guardian — Initial Database Migration
-- Version: 001_initial_schema
-- Target: PostgreSQL / Compatible RDBMS
-- ==============================================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, -- usr_...
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PATIENT', 'CAREGIVER', 'RESPONDER', 'ADMIN')),
  mode TEXT NOT NULL DEFAULT 'ELDERLY' CHECK (mode IN ('ELDERLY', 'PREGNANCY', 'GENERAL')),
  language TEXT NOT NULL DEFAULT 'en',
  phone TEXT,
  caregiver_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  responder_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Events Table (with unique client_event_id for idempotency)
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, -- evt_...
  client_event_id TEXT UNIQUE, -- Idempotency key from client/wearable
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  heart_rate INTEGER,
  spo2 INTEGER,
  activity TEXT,
  location_label TEXT,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  location_accuracy_m DOUBLE PRECISION,
  voice_response TEXT,
  source TEXT NOT NULL DEFAULT 'INTERNET' CHECK (source IN ('INTERNET', 'BLE_MESH', 'GATEWAY', 'SIMULATOR')),
  raw_payload JSONB,
  event_timestamp TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Stored Risk Assessments
CREATE TABLE IF NOT EXISTS risk_assessments (
  id TEXT PRIMARY KEY, -- rsk_...
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  status TEXT NOT NULL CHECK (status IN ('SAFE', 'WARNING', 'EMERGENCY')),
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  intervention_required BOOLEAN NOT NULL DEFAULT FALSE,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Interventions ("Are you okay?" cycle)
CREATE TABLE IF NOT EXISTS interventions (
  id TEXT PRIMARY KEY, -- int_...
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'OK', 'HELP', 'NO_RESPONSE', 'CANCELLED')),
  prompt_message TEXT NOT NULL DEFAULT 'Are you okay?',
  timer_seconds INTEGER NOT NULL DEFAULT 20,
  response_value TEXT CHECK (response_value IN ('OK', 'HELP', 'NO_RESPONSE')),
  responded_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Alerts (State machine: CREATED -> ESCALATING -> PENDING_ACK -> ACKNOWLEDGED -> RESOLVED)
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY, -- alt_...
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  risk_assessment_id TEXT REFERENCES risk_assessments(id) ON DELETE SET NULL,
  intervention_id TEXT REFERENCES interventions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'ESCALATING', 'PENDING_ACK', 'ACKNOWLEDGED', 'RESOLVED')),
  urgency TEXT NOT NULL DEFAULT 'HIGH' CHECK (urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  escalation_level INTEGER NOT NULL DEFAULT 1,
  assigned_responders JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  escalated_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Alert Acknowledgments
CREATE TABLE IF NOT EXISTS alert_acknowledgments (
  id TEXT PRIMARY KEY, -- ack_...
  alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  responder_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  responder_name TEXT,
  note TEXT,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Alert Actions (Caregiver calls/notes/outreach)
CREATE TABLE IF NOT EXISTS alert_actions (
  id TEXT PRIMARY KEY, -- act_...
  alert_id TEXT NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('CALL_PATIENT', 'CONTACT_CAREGIVER', 'DISPATCH_RESPONDER', 'ACKNOWLEDGE', 'RESOLVE', 'NOTE', 'SIMULATED_CALL')),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB,
  result TEXT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Delivery Attempts (BLE Mesh / Gateway / Cloud delivery telemetry)
CREATE TABLE IF NOT EXISTS delivery_attempts (
  id TEXT PRIMARY KEY, -- del_...
  alert_id TEXT REFERENCES alerts(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id) ON DELETE CASCADE,
  transport TEXT NOT NULL CHECK (transport IN ('INTERNET', 'BLE_MESH', 'GATEWAY', 'FCM', 'SMS', 'NOSTR')),
  packet_id TEXT,
  relay_id TEXT,
  gateway_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'FORWARDED', 'DELIVERED', 'FAILED', 'EXPIRED')),
  error_message TEXT,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Audit Timeline Entries
CREATE TABLE IF NOT EXISTS timeline_entries (
  id TEXT PRIMARY KEY, -- tml_...
  alert_id TEXT REFERENCES alerts(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  stage TEXT NOT NULL CHECK (stage IN (
    'EVENT_DETECTED', 'RISK_EVALUATED', 'INTERVENTION_STARTED',
    'INTERVENTION_RESPONDED', 'ALERT_CREATED', 'ESCALATING',
    'ACKNOWLEDGED', 'ACTION_PERFORMED', 'RESOLVED'
  )),
  title TEXT NOT NULL,
  description TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Idempotency Key Tracking
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id TEXT PRIMARY KEY, -- idm_...
  key TEXT NOT NULL UNIQUE,
  target_type TEXT NOT NULL CHECK (target_type IN ('EVENT', 'ALERT', 'INTERVENTION', 'ACTION')),
  target_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

-- ==============================================================================
-- INDEXES
-- ==============================================================================

-- Efficient active alerts lookup (Caregiver dashboard query)
CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts (status, created_at DESC) WHERE status != 'RESOLVED';
CREATE INDEX IF NOT EXISTS idx_alerts_status_created ON alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_user_status ON alerts (user_id, status);

-- Events lookup & idempotency
CREATE INDEX IF NOT EXISTS idx_events_user_time ON events (user_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_events_client_event_id ON events (client_event_id) WHERE client_event_id IS NOT NULL;

-- Risk & Intervention FK lookups
CREATE INDEX IF NOT EXISTS idx_risk_assessments_event ON risk_assessments (event_id);
CREATE INDEX IF NOT EXISTS idx_interventions_event ON interventions (event_id);

-- Timeline ordered traversal
CREATE INDEX IF NOT EXISTS idx_timeline_alert_time ON timeline_entries (alert_id, occurred_at ASC);
CREATE INDEX IF NOT EXISTS idx_timeline_event_time ON timeline_entries (event_id, occurred_at ASC);

-- Actions & Acknowledgments
CREATE INDEX IF NOT EXISTS idx_alert_actions_alert ON alert_actions (alert_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_alert_acknowledgments_alert ON alert_acknowledgments (alert_id);
CREATE INDEX IF NOT EXISTS idx_delivery_attempts_alert ON delivery_attempts (alert_id);
