# AI Guardian — Database & Persistence Guide

This directory contains the database schema, SQL migrations, TypeScript model definitions, and storage interfaces for the AI Guardian server-side emergency lifecycle.

## 1. Schema Overview

The schema is built for high reliability, deterministic emergency escalation, and strict idempotency.

### Tables

| Table | Prefix | Description | Key Relationships |
|---|---|---|---|
| `users` | `usr_` | Patient, caregiver, and responder accounts | Referenced by events, alerts, actions |
| `events` | `evt_` | Ingested sensor & trigger events | `client_event_id` UNIQUE constraint |
| `risk_assessments` | `rsk_` | Evaluated risk scores, status, and heuristic reasons | FK -> `events.id`, `users.id` |
| `interventions` | `int_` | "Are you okay?" countdown & response state | FK -> `events.id`, `users.id` |
| `alerts` | `alt_` | State-machine tracked emergencies | FK -> `events.id`, `risk_assessments.id` |
| `alert_acknowledgments` | `ack_` | Caregiver & responder acknowledgment records | FK -> `alerts.id`, `users.id` |
| `alert_actions` | `act_` | Outreach logs (call patient, contact caregiver) | FK -> `alerts.id`, `users.id` |
| `delivery_attempts` | `del_` | BLE mesh, gateway, and cloud delivery telemetry | FK -> `alerts.id`, `events.id` |
| `timeline_entries` | `tml_` | Chronological audit log of all state transitions | FK -> `alerts.id`, `events.id` |
| `idempotency_keys` | `idm_` | Request-level deduplication tracking | UNIQUE `key` |

---

## 2. Key Constraints & Guarantees

1. **Prefixed Stable IDs**: All entities use human-identifiable, sortable IDs (e.g., `usr_`, `evt_`, `alt_`, `rsk_`, `int_`).
2. **UTC Timestamps**: All timestamps are persisted in UTC (`TIMESTAMPTZ` in Postgres / ISO-8601 strings).
3. **Active Alerts Query Performance**:
   ```sql
   CREATE INDEX idx_alerts_active ON alerts (status, created_at DESC) WHERE status != 'RESOLVED';
   ```
4. **Idempotency Guarantee**:
   - `events.client_event_id` is unique. Duplicate submissions from the patient device or gateway replay will return the existing record rather than creating a duplicate alert.
5. **Alert State Machine**:
   - Explicit states: `CREATED` $\rightarrow$ `ESCALATING` $\rightarrow$ `PENDING_ACK` $\rightarrow$ `ACKNOWLEDGED` $\rightarrow$ `RESOLVED`.

---

## 3. How to Run Migrations

### Using `psql` / PostgreSQL CLI:
```bash
psql -h localhost -p 5432 -U postgres -d ai_guardian -f src/db/migrations/001_initial_schema.sql
```

### Using Docker:
```bash
# Start a local PostgreSQL container
docker run --name ai-guardian-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ai_guardian -p 5432:5432 -d postgres:16-alpine

# Apply migrations
docker exec -i ai-guardian-postgres psql -U postgres -d ai_guardian < src/db/migrations/001_initial_schema.sql
```

---

## 4. Track A Integration Boundary

The adapter in `src/lib/integration/trackA.ts` maps shared client/scenario shapes (`PatientEventInput` and `RiskAssessment`) to internal storage records (`EventRecord` and `RiskAssessmentRecord`) without polluting business logic.
