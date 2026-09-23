-- Migration: 003_operational_tables.sql
-- Description: Create operational tables: game_attempts, location_completions,
--              remedial_assignments, and stage_transitions with idempotency constraints.
-- Task: TASK-004 (SLICE-001)

-- 1. Game Attempts Table
-- Records up to 3 game attempts per team visit at a station.
CREATE TABLE IF NOT EXISTS game_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    location_code TEXT NOT NULL,
    attempt_number INT NOT NULL,
    result TEXT NOT NULL,
    operator_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_game_attempts_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT fk_game_attempts_location FOREIGN KEY (location_code) REFERENCES locations(code),
    CONSTRAINT chk_game_attempts_attempt_number CHECK (attempt_number BETWEEN 1 AND 3),
    CONSTRAINT chk_game_attempts_result CHECK (result IN ('PASS', 'FAIL'))
);

CREATE INDEX IF NOT EXISTS idx_game_attempts_team_id ON game_attempts(team_id);
CREATE INDEX IF NOT EXISTS idx_game_attempts_location ON game_attempts(location_code);
CREATE INDEX IF NOT EXISTS idx_game_attempts_team_location ON game_attempts(team_id, location_code);

-- 2. Location Completions Table
-- Records confirmed completions for locations.
-- Partial unique index enforces at most one NORMAL completion per team per location,
-- while allowing multiple REMEDIAL completions.
CREATE TABLE IF NOT EXISTS location_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    location_code TEXT NOT NULL,
    completion_type TEXT NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    operator_id UUID NOT NULL,
    CONSTRAINT fk_location_completions_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT fk_location_completions_location FOREIGN KEY (location_code) REFERENCES locations(code),
    CONSTRAINT chk_location_completions_type CHECK (completion_type IN ('NORMAL', 'REMEDIAL'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_normal_completion
ON location_completions(team_id, location_code)
WHERE completion_type = 'NORMAL';

CREATE INDEX IF NOT EXISTS idx_location_completions_team_id ON location_completions(team_id);

-- 3. Remedial Assignments Table
-- Tracks remedial assignments generated after 3 failures at Stage 2 or 3.
CREATE TABLE IF NOT EXISTS remedial_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    failed_location TEXT NOT NULL,
    remedial_location TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    assigned_by UUID NOT NULL,
    completed_by UUID,
    CONSTRAINT fk_remedial_assignments_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT fk_remedial_assignments_failed FOREIGN KEY (failed_location) REFERENCES locations(code),
    CONSTRAINT fk_remedial_assignments_remedial FOREIGN KEY (remedial_location) REFERENCES locations(code),
    CONSTRAINT chk_remedial_assignments_status CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED_BACK_TO_QUEUE', 'CANCELLED')),
    CONSTRAINT chk_remedial_assignments_distinct_locations CHECK (failed_location <> remedial_location)
);

CREATE INDEX IF NOT EXISTS idx_remedial_assignments_team_id ON remedial_assignments(team_id);
CREATE INDEX IF NOT EXISTS idx_remedial_assignments_status ON remedial_assignments(status);

-- 4. Stage Transitions Table
-- Records atomic stage releases by Pavilion operators.
-- Unique constraint on (team_id, stage_number) ensures idempotency.
CREATE TABLE IF NOT EXISTS stage_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    stage_number INT NOT NULL,
    operator_id UUID NOT NULL,
    transitioned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_stage_transitions_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT chk_stage_transitions_stage_number CHECK (stage_number BETWEEN 1 AND 3),
    CONSTRAINT uq_stage_transitions_team_stage UNIQUE (team_id, stage_number)
);

CREATE INDEX IF NOT EXISTS idx_stage_transitions_team_id ON stage_transitions(team_id);
