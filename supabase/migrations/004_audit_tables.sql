-- Migration: 004_audit_tables.sql
-- Description: Create card_replacements, audit_log, and anomaly_flags tables.
--              Audit log immutability is enforced via RLS (no UPDATE/DELETE policies,
--              configured in TASK-010–012).
-- Task: TASK-005 (SLICE-001)

-- 1. Card Replacements Table
-- Records replacement cards issued by Pavilion operators for lost/damaged cards.
CREATE TABLE IF NOT EXISTS card_replacements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    replacement_number INT NOT NULL CHECK (replacement_number >= 1),
    issued_by UUID NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_card_replacements_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT uq_card_replacements_team_number UNIQUE (team_id, replacement_number)
);

CREATE INDEX IF NOT EXISTS idx_card_replacements_team_id ON card_replacements(team_id);

-- 2. Audit Log Table
-- Immutable audit log recording every state transition, attempt, release, and override.
-- Note: RLS policies (INSERT only, NO UPDATE, NO DELETE) are configured in TASK-010/011/012.
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL,
    action TEXT NOT NULL,
    team_id TEXT,
    location_code TEXT,
    old_state JSONB,
    new_state JSONB,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_audit_log_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT fk_audit_log_location FOREIGN KEY (location_code) REFERENCES locations(code)
);

CREATE INDEX IF NOT EXISTS idx_audit_log_team_id ON audit_log(team_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor_id ON audit_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at DESC);

-- 3. Anomaly Flags Table
-- Tracks operational anomalies surfaced for admin review and resolution.
CREATE TABLE IF NOT EXISTS anomaly_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT,
    anomaly_type TEXT NOT NULL,
    description TEXT NOT NULL,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved BOOLEAN NOT NULL DEFAULT false,
    resolved_by UUID,
    resolved_at TIMESTAMPTZ,
    CONSTRAINT fk_anomaly_flags_team FOREIGN KEY (team_id) REFERENCES teams(team_id)
);

CREATE INDEX IF NOT EXISTS idx_anomaly_flags_team_id ON anomaly_flags(team_id);
CREATE INDEX IF NOT EXISTS idx_anomaly_flags_resolved ON anomaly_flags(resolved);
