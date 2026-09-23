-- Migration: 002_teams.sql
-- Description: Create teams table with participant fields, route, stage tracking,
--              and auto-updating updated_at trigger.
-- Task: TASK-003 (SLICE-001)

-- Note on Route-Prefix Consistency:
-- The DB check enforces that team_id matches '^[WMD][0-9]{3}$' and route IN ('WHITE','MILK','DARK').
-- Cross-field consistency (e.g. 'W' prefix -> 'WHITE', 'M' -> 'MILK', 'D' -> 'DARK')
-- is enforced at the application/API layer during team creation and CSV import (TASK-015/016).

CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    route TEXT NOT NULL,
    current_stage INT NOT NULL DEFAULT 1,
    finished_at TIMESTAMPTZ,
    participant_1_name TEXT NOT NULL,
    participant_1_roll TEXT,
    participant_2_name TEXT NOT NULL,
    participant_2_roll TEXT,
    participant_3_name TEXT NOT NULL,
    participant_3_roll TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_teams_team_id UNIQUE (team_id),
    CONSTRAINT chk_teams_team_id_format CHECK (team_id ~ '^[WMD][0-9]{3}$'),
    CONSTRAINT chk_teams_route CHECK (route IN ('WHITE', 'MILK', 'DARK')),
    CONSTRAINT chk_teams_current_stage CHECK (current_stage BETWEEN 1 AND 3)
);

CREATE INDEX IF NOT EXISTS idx_teams_route ON teams(route);
CREATE INDEX IF NOT EXISTS idx_teams_current_stage ON teams(current_stage);

-- Trigger function to automatically update updated_at timestamp on row modification
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_teams_updated_at ON teams;
CREATE TRIGGER update_teams_updated_at
BEFORE UPDATE ON teams
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();
