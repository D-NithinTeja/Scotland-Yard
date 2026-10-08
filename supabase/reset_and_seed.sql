-- =============================================================================
-- Scotland Yard Operations — Master Database Reset & Seed Script
-- =============================================================================
--
-- This script completely resets and rebuilds the Scotland Yard database:
--   1. Drops all existing views, functions, triggers, and tables in dependency order
--   2. Recreates all 12 tables with constraints, indexes, and auto-updating triggers
--   3. Sets up RLS helper functions and Row Level Security policies
--   4. Installs atomic RPC functions (completions, stage releases, final finish)
--   5. Creates anomaly detection views
--   6. Seeds physical locations, route stage sequences, and remedial mappings
--
-- Instructions:
--   - Supabase Dashboard: Open SQL Editor, paste this entire file, and click "Run".
--   - Supabase CLI: Save to supabase/migrations or run via `supabase db reset`.
-- =============================================================================

BEGIN;

-- =============================================================================
-- 1. DROP EXISTING OBJECTS (CLEAN SLATE)
-- =============================================================================

-- Drop Anomaly Views
DROP VIEW IF EXISTS v_anomaly_repeated_overrides CASCADE;
DROP VIEW IF EXISTS v_anomaly_duplicate_completion CASCADE;
DROP VIEW IF EXISTS v_anomaly_simultaneous_conflicting_activity CASCADE;
DROP VIEW IF EXISTS v_anomaly_premature_final_completion CASCADE;
DROP VIEW IF EXISTS v_anomaly_premature_stage_transition CASCADE;
DROP VIEW IF EXISTS route_locations CASCADE;
DROP VIEW IF EXISTS v_anomaly_remedial_without_assignment CASCADE;
DROP VIEW IF EXISTS v_anomaly_completion_without_attempt CASCADE;

-- Drop RPC Functions
DROP FUNCTION IF EXISTS record_final_completion(TEXT, UUID) CASCADE;
DROP FUNCTION IF EXISTS release_stage(TEXT, INT, UUID) CASCADE;
DROP FUNCTION IF EXISTS record_location_completion(TEXT, TEXT, TEXT, UUID) CASCADE;
DROP FUNCTION IF EXISTS auth_station() CASCADE;
DROP FUNCTION IF EXISTS auth_role() CASCADE;
DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;

-- Drop Tables (in reverse foreign-key dependency order)
DROP TABLE IF EXISTS audit_log CASCADE;
DROP TABLE IF EXISTS anomaly_flags CASCADE;
DROP TABLE IF EXISTS card_replacements CASCADE;
DROP TABLE IF EXISTS stage_transitions CASCADE;
DROP TABLE IF EXISTS remedial_assignments CASCADE;
DROP TABLE IF EXISTS location_completions CASCADE;
DROP TABLE IF EXISTS game_attempts CASCADE;
DROP TABLE IF EXISTS user_profiles CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS remedial_mappings CASCADE;
DROP TABLE IF EXISTS route_stages CASCADE;
DROP TABLE IF EXISTS locations CASCADE;


-- =============================================================================
-- 2. CREATE CONFIGURATION & BASE TABLES
-- =============================================================================

-- 1. Locations Table (6 physical stations on NITK campus)
CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_locations_code UNIQUE (code)
);

-- 2. Route Stages Table (Maps routes to 2 locations per stage)
CREATE TABLE route_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route TEXT NOT NULL,
    stage_number INT NOT NULL,
    location_1 TEXT NOT NULL,
    location_2 TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_route_stages_route CHECK (route IN ('WHITE', 'MILK', 'DARK')),
    CONSTRAINT chk_route_stages_stage_number CHECK (stage_number BETWEEN 1 AND 3),
    CONSTRAINT fk_route_stages_location_1 FOREIGN KEY (location_1) REFERENCES locations(code),
    CONSTRAINT fk_route_stages_location_2 FOREIGN KEY (location_2) REFERENCES locations(code),
    CONSTRAINT uq_route_stages_route_stage UNIQUE (route, stage_number),
    CONSTRAINT chk_route_stages_distinct_locations CHECK (location_1 <> location_2)
);

CREATE INDEX idx_route_stages_location_1 ON route_stages(location_1);
CREATE INDEX idx_route_stages_location_2 ON route_stages(location_2);

-- 3. Remedial Mappings Table (Deterministic mapping for Stage 2 & 3 failures)
CREATE TABLE remedial_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route TEXT NOT NULL,
    failed_location TEXT NOT NULL,
    remedial_location TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_remedial_mappings_route CHECK (route IN ('WHITE', 'MILK', 'DARK')),
    CONSTRAINT fk_remedial_mappings_failed FOREIGN KEY (failed_location) REFERENCES locations(code),
    CONSTRAINT fk_remedial_mappings_remedial FOREIGN KEY (remedial_location) REFERENCES locations(code),
    CONSTRAINT uq_remedial_mappings_route_failed UNIQUE (route, failed_location),
    CONSTRAINT chk_remedial_mappings_distinct_locations CHECK (failed_location <> remedial_location)
);

CREATE INDEX idx_remedial_mappings_failed ON remedial_mappings(failed_location);
CREATE INDEX idx_remedial_mappings_remedial ON remedial_mappings(remedial_location);

-- 4. Teams Table
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    team_name TEXT,
    captain_phone TEXT,
    captain_email TEXT,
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

CREATE INDEX idx_teams_route ON teams(route);
CREATE INDEX idx_teams_current_stage ON teams(current_stage);

-- Auto-update trigger for teams.updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_teams_updated_at
BEFORE UPDATE ON teams
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- 5. User Profiles Table (Linked to auth.users)
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY,
    role TEXT NOT NULL,
    assigned_station TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_user_profiles_auth_user FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
    CONSTRAINT chk_user_profiles_role CHECK (role IN ('super_admin', 'pavilion_operator', 'location_operator')),
    CONSTRAINT fk_user_profiles_station FOREIGN KEY (assigned_station) REFERENCES locations(code)
);

CREATE INDEX idx_user_profiles_role ON user_profiles(role);
CREATE INDEX idx_user_profiles_station ON user_profiles(assigned_station) WHERE assigned_station IS NOT NULL;

-- 6. Game Attempts Table
CREATE TABLE game_attempts (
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

CREATE INDEX idx_game_attempts_team_id ON game_attempts(team_id);
CREATE INDEX idx_game_attempts_location ON game_attempts(location_code);
CREATE INDEX idx_game_attempts_team_location ON game_attempts(team_id, location_code);

-- 7. Location Completions Table
CREATE TABLE location_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    location_code TEXT NOT NULL,
    completion_type TEXT NOT NULL,
    voided BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    operator_id UUID NOT NULL,
    CONSTRAINT fk_location_completions_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT fk_location_completions_location FOREIGN KEY (location_code) REFERENCES locations(code),
    CONSTRAINT chk_location_completions_type CHECK (completion_type IN ('NORMAL', 'REMEDIAL'))
);

CREATE UNIQUE INDEX uq_normal_completion
ON location_completions(team_id, location_code)
WHERE completion_type = 'NORMAL';

CREATE INDEX idx_location_completions_team_id ON location_completions(team_id);
CREATE INDEX idx_location_completions_voided ON location_completions(voided);

-- 8. Remedial Assignments Table
CREATE TABLE remedial_assignments (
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

CREATE UNIQUE INDEX uq_remedial_assignments_pending
ON remedial_assignments (team_id, failed_location)
WHERE status = 'PENDING';

CREATE INDEX idx_remedial_assignments_team_id ON remedial_assignments(team_id);
CREATE INDEX idx_remedial_assignments_status ON remedial_assignments(status);

-- 9. Stage Transitions Table
CREATE TABLE stage_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    stage_number INT NOT NULL,
    operator_id UUID NOT NULL,
    transitioned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_stage_transitions_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT chk_stage_transitions_stage_number CHECK (stage_number BETWEEN 1 AND 3),
    CONSTRAINT uq_stage_transitions_team_stage UNIQUE (team_id, stage_number)
);

CREATE INDEX idx_stage_transitions_team_id ON stage_transitions(team_id);

-- 10. Card Replacements Table
CREATE TABLE card_replacements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    replacement_number INT NOT NULL CHECK (replacement_number >= 1),
    issued_by UUID NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_card_replacements_team FOREIGN KEY (team_id) REFERENCES teams(team_id),
    CONSTRAINT uq_card_replacements_team_number UNIQUE (team_id, replacement_number)
);

CREATE INDEX idx_card_replacements_team_id ON card_replacements(team_id);

-- 11. Audit Log Table (Immutable Append-Only Log)
CREATE TABLE audit_log (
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

CREATE INDEX idx_audit_log_team_id ON audit_log(team_id);
CREATE INDEX idx_audit_log_actor_id ON audit_log(actor_id);
CREATE INDEX idx_audit_log_created_at ON audit_log(created_at DESC);

-- 12. Anomaly Flags Table
CREATE TABLE anomaly_flags (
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

CREATE INDEX idx_anomaly_flags_team_id ON anomaly_flags(team_id);
CREATE INDEX idx_anomaly_flags_resolved ON anomaly_flags(resolved);


-- =============================================================================
-- 3. RLS HELPER FUNCTIONS & POLICIES
-- =============================================================================

CREATE OR REPLACE FUNCTION auth_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM user_profiles
    WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION auth_station()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT assigned_station
    FROM user_profiles
    WHERE id = auth.uid()
$$;

-- Enable Row Level Security on all 12 tables
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE remedial_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE remedial_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE stage_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_replacements ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomaly_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- ── Super Admin Policies (Full Access) ──
CREATE POLICY "super_admin_all_locations" ON locations FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_route_stages" ON route_stages FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_remedial_mappings" ON remedial_mappings FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_teams" ON teams FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_game_attempts" ON game_attempts FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_location_completions" ON location_completions FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_remedial_assignments" ON remedial_assignments FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_stage_transitions" ON stage_transitions FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_card_replacements" ON card_replacements FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_anomaly_flags" ON anomaly_flags FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');
CREATE POLICY "super_admin_all_user_profiles" ON user_profiles FOR ALL TO authenticated USING (auth_role() = 'super_admin') WITH CHECK (auth_role() = 'super_admin');

-- User profile self-read policy
CREATE POLICY "users_read_own_profile" ON user_profiles FOR SELECT TO authenticated USING (id = auth.uid());

-- Location Operator station switching policy
CREATE POLICY "location_operator_update_own_station" ON user_profiles FOR UPDATE TO authenticated
    USING (id = auth.uid() AND auth_role() = 'location_operator')
    WITH CHECK (id = auth.uid() AND auth_role() = 'location_operator');

-- ── Audit Log Policies (Append-Only) ──
CREATE POLICY "super_admin_select_audit_log" ON audit_log FOR SELECT TO authenticated USING (auth_role() = 'super_admin');
CREATE POLICY "authenticated_insert_audit_log" ON audit_log FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

-- ── Pavilion Operator Policies ──
CREATE POLICY "pavilion_operator_select_teams" ON teams FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_location_completions" ON location_completions FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_remedial_assignments" ON remedial_assignments FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_game_attempts" ON game_attempts FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_stage_transitions" ON stage_transitions FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_anomaly_flags" ON anomaly_flags FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_card_replacements" ON card_replacements FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_locations" ON locations FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_route_stages" ON route_stages FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_select_remedial_mappings" ON remedial_mappings FOR SELECT TO authenticated USING (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_insert_stage_transitions" ON stage_transitions FOR INSERT TO authenticated WITH CHECK (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_insert_card_replacements" ON card_replacements FOR INSERT TO authenticated WITH CHECK (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_insert_anomaly_flags" ON anomaly_flags FOR INSERT TO authenticated WITH CHECK (auth_role() = 'pavilion_operator');
CREATE POLICY "pavilion_operator_update_anomaly_flags" ON anomaly_flags FOR UPDATE TO authenticated USING (auth_role() = 'pavilion_operator') WITH CHECK (auth_role() = 'pavilion_operator');

-- ── Location Operator Policies (Station-Scoped) ──
CREATE POLICY "location_operator_select_teams" ON teams FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_locations" ON locations FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_route_stages" ON route_stages FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_remedial_mappings" ON remedial_mappings FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_stage_transitions" ON stage_transitions FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_location_completions" ON location_completions FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_remedial_assignments" ON remedial_assignments FOR SELECT TO authenticated USING (auth_role() = 'location_operator');
CREATE POLICY "location_operator_select_game_attempts" ON game_attempts FOR SELECT TO authenticated USING (auth_role() = 'location_operator' AND location_code = auth_station());
CREATE POLICY "location_operator_insert_game_attempts" ON game_attempts FOR INSERT TO authenticated WITH CHECK (auth_role() = 'location_operator' AND location_code = auth_station());
CREATE POLICY "location_operator_insert_location_completions" ON location_completions FOR INSERT TO authenticated WITH CHECK (auth_role() = 'location_operator' AND location_code = auth_station());
CREATE POLICY "location_operator_insert_remedial_assignments" ON remedial_assignments FOR INSERT TO authenticated WITH CHECK (auth_role() = 'location_operator' AND failed_location = auth_station() AND assigned_by = auth.uid());
CREATE POLICY "location_operator_update_remedial_assignments" ON remedial_assignments FOR UPDATE TO authenticated
    USING (auth_role() = 'location_operator' AND (assigned_by = auth.uid() OR remedial_location = auth_station()))
    WITH CHECK (auth_role() = 'location_operator' AND (assigned_by = auth.uid() OR remedial_location = auth_station()));


-- =============================================================================
-- 4. ATOMIC RPC FUNCTIONS
-- =============================================================================

-- 1. record_location_completion RPC
CREATE OR REPLACE FUNCTION record_location_completion(
    p_team_id TEXT,
    p_location_code TEXT,
    p_completion_type TEXT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_existing RECORD;
    v_completion_id UUID;
    v_completed_at TIMESTAMPTZ;
    v_route_stage RECORD;
    v_stage_loc1_done BOOLEAN;
    v_stage_loc2_done BOOLEAN;
BEGIN
    IF p_completion_type NOT IN ('NORMAL', 'REMEDIAL') THEN
        RAISE EXCEPTION 'Invalid completion type: %. Must be NORMAL or REMEDIAL', p_completion_type USING ERRCODE = 'P0006';
    END IF;

    SELECT * INTO v_team
    FROM teams
    WHERE team_id = p_team_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team % not found', p_team_id USING ERRCODE = 'P0002';
    END IF;

    IF v_team.finished_at IS NOT NULL THEN
        RAISE EXCEPTION 'Team % has already finished the event', p_team_id USING ERRCODE = 'P0003';
    END IF;

    IF p_completion_type = 'NORMAL' THEN
        SELECT id, completed_at INTO v_existing
        FROM location_completions
        WHERE team_id = p_team_id
          AND location_code = p_location_code
          AND completion_type = 'NORMAL'
          AND voided = false;

        IF FOUND THEN
            RETURN jsonb_build_object(
                'completion_id', v_existing.id,
                'completed_at_utc', v_existing.completed_at,
                'completion_type', 'NORMAL',
                'was_duplicate', true
            );
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM route_stages
            WHERE route = v_team.route
              AND stage_number = v_team.current_stage
              AND (location_1 = p_location_code OR location_2 = p_location_code)
        ) THEN
            RAISE EXCEPTION 'Location % is not part of stage % for route %', p_location_code, v_team.current_stage, v_team.route USING ERRCODE = 'P0005';
        END IF;
    ELSIF p_completion_type = 'REMEDIAL' THEN
        IF NOT EXISTS (
            SELECT 1 FROM remedial_assignments
            WHERE team_id = p_team_id
              AND remedial_location = p_location_code
              AND status IN ('PENDING', 'FAILED_BACK_TO_QUEUE')
        ) THEN
            RAISE EXCEPTION 'No pending remedial assignment found for team % at %', p_team_id, p_location_code USING ERRCODE = 'P0004';
        END IF;
    END IF;

    v_completed_at := now();
    INSERT INTO location_completions (
        team_id,
        location_code,
        completion_type,
        completed_at,
        operator_id
    ) VALUES (
        p_team_id,
        p_location_code,
        p_completion_type,
        v_completed_at,
        p_operator_id
    )
    RETURNING id INTO v_completion_id;

    IF p_completion_type = 'REMEDIAL' THEN
        UPDATE remedial_assignments
        SET status = 'COMPLETED',
            completed_at = v_completed_at,
            completed_by = p_operator_id
        WHERE team_id = p_team_id
          AND remedial_location = p_location_code
          AND status IN ('PENDING', 'FAILED_BACK_TO_QUEUE');
    END IF;

    IF p_completion_type = 'NORMAL' AND v_team.current_stage < 3 THEN
        SELECT location_1, location_2 INTO v_route_stage
        FROM route_stages
        WHERE route = v_team.route
          AND stage_number = v_team.current_stage;

        IF FOUND THEN
            SELECT EXISTS (
                SELECT 1 FROM location_completions
                WHERE team_id = p_team_id
                  AND location_code = v_route_stage.location_1
                  AND completion_type = 'NORMAL'
                  AND voided = false
            ) INTO v_stage_loc1_done;

            SELECT EXISTS (
                SELECT 1 FROM location_completions
                WHERE team_id = p_team_id
                  AND location_code = v_route_stage.location_2
                  AND completion_type = 'NORMAL'
                  AND voided = false
            ) INTO v_stage_loc2_done;

            IF v_stage_loc1_done AND v_stage_loc2_done THEN
                UPDATE teams
                SET current_stage = current_stage + 1,
                    updated_at = v_completed_at
                WHERE team_id = p_team_id;
            END IF;
        END IF;
    END IF;

    INSERT INTO audit_log (
        actor_id,
        action,
        team_id,
        location_code,
        new_state,
        metadata,
        created_at
    ) VALUES (
        p_operator_id,
        'LOCATION_COMPLETION',
        p_team_id,
        p_location_code,
        jsonb_build_object(
            'completion_id', v_completion_id,
            'completion_type', p_completion_type,
            'completed_at', v_completed_at
        ),
        jsonb_build_object(
            'completion_type', p_completion_type,
            'is_remedial', (p_completion_type = 'REMEDIAL')
        ),
        v_completed_at
    );

    RETURN jsonb_build_object(
        'completion_id', v_completion_id,
        'completed_at_utc', v_completed_at,
        'completion_type', p_completion_type,
        'was_duplicate', false
    );
END;
$$;

-- 2. release_stage RPC
CREATE OR REPLACE FUNCTION release_stage(
    p_team_id TEXT,
    p_stage_number INT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_existing RECORD;
    v_transition_id UUID;
    v_transitioned_at TIMESTAMPTZ;
    v_route_stage RECORD;
    v_loc1_done BOOLEAN;
    v_loc2_done BOOLEAN;
BEGIN
    IF p_stage_number < 1 OR p_stage_number > 3 THEN
        RAISE EXCEPTION 'Invalid stage number: %. Must be between 1 and 3', p_stage_number USING ERRCODE = 'P0006';
    END IF;

    SELECT * INTO v_team
    FROM teams
    WHERE team_id = p_team_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team % not found', p_team_id USING ERRCODE = 'P0002';
    END IF;

    IF v_team.finished_at IS NOT NULL THEN
        RAISE EXCEPTION 'Team % has already finished the event', p_team_id USING ERRCODE = 'P0003';
    END IF;

    SELECT id, transitioned_at INTO v_existing
    FROM stage_transitions
    WHERE team_id = p_team_id
      AND stage_number = p_stage_number;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'transition_id', v_existing.id,
            'stage_number', p_stage_number,
            'transitioned_at_utc', v_existing.transitioned_at,
            'already_released', true
        );
    END IF;

    SELECT location_1, location_2 INTO v_route_stage
    FROM route_stages
    WHERE route = v_team.route
      AND stage_number = p_stage_number;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Route stage config not found for route % and stage %', v_team.route, p_stage_number USING ERRCODE = 'P0005';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM location_completions
        WHERE team_id = p_team_id
          AND location_code = v_route_stage.location_1
          AND completion_type = 'NORMAL'
          AND voided = false
    ) INTO v_loc1_done;

    SELECT EXISTS (
        SELECT 1 FROM location_completions
        WHERE team_id = p_team_id
          AND location_code = v_route_stage.location_2
          AND completion_type = 'NORMAL'
          AND voided = false
    ) INTO v_loc2_done;

    IF NOT (v_loc1_done AND v_loc2_done) THEN
        RAISE EXCEPTION 'Stage % locations incomplete. Both locations must have NORMAL completion records before stage can be released.', p_stage_number USING ERRCODE = 'P0007';
    END IF;

    v_transitioned_at := now();
    INSERT INTO stage_transitions (
        team_id,
        stage_number,
        operator_id,
        transitioned_at
    ) VALUES (
        p_team_id,
        p_stage_number,
        p_operator_id,
        v_transitioned_at
    )
    ON CONFLICT (team_id, stage_number) DO NOTHING
    RETURNING id INTO v_transition_id;

    IF v_transition_id IS NULL THEN
        SELECT id, transitioned_at INTO v_existing
        FROM stage_transitions
        WHERE team_id = p_team_id
          AND stage_number = p_stage_number;

        RETURN jsonb_build_object(
            'transition_id', v_existing.id,
            'stage_number', p_stage_number,
            'transitioned_at_utc', v_existing.transitioned_at,
            'already_released', true
        );
    END IF;

    IF p_stage_number < 3 THEN
        UPDATE teams
        SET current_stage = GREATEST(current_stage, p_stage_number + 1),
            updated_at = v_transitioned_at
        WHERE team_id = p_team_id;
    END IF;

    INSERT INTO audit_log (
        actor_id,
        action,
        team_id,
        location_code,
        new_state,
        metadata,
        created_at
    ) VALUES (
        p_operator_id,
        'STAGE_RELEASED',
        p_team_id,
        NULL,
        jsonb_build_object(
            'transition_id', v_transition_id,
            'stage_number', p_stage_number,
            'transitioned_at', v_transitioned_at
        ),
        jsonb_build_object(
            'stage_number', p_stage_number,
            'route', v_team.route
        ),
        v_transitioned_at
    );

    RETURN jsonb_build_object(
        'transition_id', v_transition_id,
        'stage_number', p_stage_number,
        'transitioned_at_utc', v_transitioned_at,
        'already_released', false
    );
END;
$$;

-- 3. record_final_completion RPC (with atomic Stage 3 verification)
CREATE OR REPLACE FUNCTION record_final_completion(
    p_team_id TEXT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_stage3_complete BOOLEAN := false;
    v_route_stage RECORD;
    v_loc1_done BOOLEAN := false;
    v_loc2_done BOOLEAN := false;
    v_finished_at TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_team
    FROM teams
    WHERE team_id = p_team_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team % not found', p_team_id USING ERRCODE = 'P0002';
    END IF;

    IF v_team.finished_at IS NOT NULL THEN
        RETURN jsonb_build_object(
            'team_id', p_team_id,
            'finished_at_utc', v_team.finished_at,
            'is_new', false
        );
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM stage_transitions
        WHERE team_id = p_team_id
          AND stage_number = 3
    ) INTO v_stage3_complete;

    IF NOT v_stage3_complete THEN
        IF v_team.current_stage >= 3 THEN
            SELECT location_1, location_2 INTO v_route_stage
            FROM route_stages
            WHERE route = v_team.route
              AND stage_number = 3;

            IF FOUND THEN
                SELECT EXISTS (
                    SELECT 1 FROM location_completions
                    WHERE team_id = p_team_id
                      AND location_code = v_route_stage.location_1
                      AND completion_type = 'NORMAL'
                      AND voided = false
                ) INTO v_loc1_done;

                SELECT EXISTS (
                    SELECT 1 FROM location_completions
                    WHERE team_id = p_team_id
                      AND location_code = v_route_stage.location_2
                      AND completion_type = 'NORMAL'
                      AND voided = false
                ) INTO v_loc2_done;

                IF v_loc1_done AND v_loc2_done THEN
                    v_stage3_complete := true;
                END IF;
            END IF;
        END IF;
    END IF;

    IF NOT v_stage3_complete THEN
        RAISE EXCEPTION 'Stage 3 is not complete. Team % must complete Stage 3 before final finish can be recorded.', p_team_id USING ERRCODE = 'P0008';
    END IF;

    v_finished_at := now();

    INSERT INTO stage_transitions (
        team_id,
        stage_number,
        operator_id,
        transitioned_at
    ) VALUES (
        p_team_id,
        3,
        p_operator_id,
        v_finished_at
    )
    ON CONFLICT (team_id, stage_number) DO NOTHING;

    UPDATE teams
    SET finished_at = v_finished_at,
        updated_at = v_finished_at
    WHERE team_id = p_team_id
      AND finished_at IS NULL;

    INSERT INTO audit_log (
        actor_id,
        action,
        team_id,
        location_code,
        new_state,
        metadata,
        created_at
    ) VALUES (
        p_operator_id,
        'FINAL_COMPLETION',
        p_team_id,
        NULL,
        jsonb_build_object(
            'finished_at', v_finished_at
        ),
        jsonb_build_object(
            'route', v_team.route,
            'final_stage', 3
        ),
        v_finished_at
    );

    RETURN jsonb_build_object(
        'team_id', p_team_id,
        'finished_at_utc', v_finished_at,
        'is_new', true
    );
END;
$$;


-- =============================================================================
-- 5. ANOMALY DETECTION VIEWS
-- =============================================================================

CREATE OR REPLACE VIEW v_anomaly_completion_without_attempt AS
SELECT
    lc.id AS completion_id,
    lc.team_id,
    lc.location_code,
    'COMPLETION_WITHOUT_ATTEMPT' AS anomaly_type,
    'Team ' || lc.team_id || ' has completion at ' || lc.location_code || ' without a recorded PASS attempt' AS description
FROM location_completions lc
LEFT JOIN game_attempts ga
    ON lc.team_id = ga.team_id
    AND lc.location_code = ga.location_code
    AND ga.result = 'PASS'
WHERE ga.id IS NULL AND lc.voided = false;

CREATE OR REPLACE VIEW v_anomaly_remedial_without_assignment AS
SELECT
    lc.id AS completion_id,
    lc.team_id,
    lc.location_code,
    'REMEDIAL_WITHOUT_ASSIGNMENT' AS anomaly_type,
    'Team ' || lc.team_id || ' has remedial completion at ' || lc.location_code || ' without a remedial assignment record' AS description
FROM location_completions lc
LEFT JOIN remedial_assignments ra
    ON lc.team_id = ra.team_id
    AND lc.location_code = ra.remedial_location
WHERE lc.completion_type = 'REMEDIAL'
  AND lc.voided = false
  AND ra.id IS NULL;

CREATE OR REPLACE VIEW route_locations AS
SELECT route, stage_number, location_1 AS location_code FROM route_stages
UNION ALL
SELECT route, stage_number, location_2 AS location_code FROM route_stages;

CREATE OR REPLACE VIEW v_anomaly_premature_stage_transition AS
SELECT
    st.id AS transition_id,
    st.team_id,
    st.stage_number,
    'PREMATURE_STAGE_TRANSITION' AS anomaly_type,
    'Stage ' || st.stage_number || ' release recorded for Team ' || st.team_id || ' before required stage locations were normally completed' AS description
FROM stage_transitions st
JOIN teams t ON st.team_id = t.team_id
JOIN route_locations rl ON t.route = rl.route AND rl.stage_number = st.stage_number
LEFT JOIN location_completions lc
    ON lc.team_id = st.team_id
    AND lc.location_code = rl.location_code
    AND lc.completion_type = 'NORMAL'
    AND lc.voided = false
    AND lc.completed_at <= st.transitioned_at
WHERE lc.id IS NULL
GROUP BY st.id, st.team_id, st.stage_number;

CREATE OR REPLACE VIEW v_anomaly_premature_final_completion AS
SELECT
    t.team_id,
    'PREMATURE_FINAL_COMPLETION' AS anomaly_type,
    'Team ' || t.team_id || ' has finished_at recorded but missing Stage 3 release record' AS description
FROM teams t
LEFT JOIN stage_transitions st
    ON t.team_id = st.team_id
    AND st.stage_number = 3
WHERE t.finished_at IS NOT NULL
  AND st.id IS NULL;

CREATE OR REPLACE VIEW v_anomaly_simultaneous_conflicting_activity AS
SELECT
    g1.team_id,
    'SIMULTANEOUS_CONFLICTING_ACTIVITY' AS anomaly_type,
    'Team ' || g1.team_id || ' recorded activity at ' || g1.location_code || ' and ' || g2.location_code || ' within 5 minutes' AS description
FROM game_attempts g1
JOIN game_attempts g2
    ON g1.team_id = g2.team_id
    AND g1.location_code <> g2.location_code
    AND g1.id < g2.id
    AND abs(extract(epoch from (g1.created_at - g2.created_at))) <= 300
GROUP BY g1.team_id, g1.location_code, g2.location_code;

CREATE OR REPLACE VIEW v_anomaly_duplicate_completion AS
SELECT
    team_id,
    location_code,
    'DUPLICATE_COMPLETION' AS anomaly_type,
    'Team ' || team_id || ' has multiple normal completions at ' || location_code AS description
FROM location_completions
WHERE completion_type = 'NORMAL' AND voided = false
GROUP BY team_id, location_code
HAVING COUNT(*) > 1;

CREATE OR REPLACE VIEW v_anomaly_repeated_overrides AS
SELECT
    team_id,
    'REPEATED_OVERRIDES' AS anomaly_type,
    'Team ' || team_id || ' has received ' || COUNT(*) || ' manual administrative overrides' AS description
FROM audit_log
WHERE action LIKE 'ADMIN_OVERRIDE%' AND team_id IS NOT NULL
GROUP BY team_id
HAVING COUNT(*) > 3;


-- =============================================================================
-- 6. SEED CONFIGURATION DATA (LOCATIONS, ROUTES, REMEDIAL MAPPINGS)
-- =============================================================================

-- Physical Stations
INSERT INTO locations (id, code, name, active) VALUES
  (gen_random_uuid(), 'A1', 'STEP',                            true),
  (gen_random_uuid(), 'A2', 'Student Activity Centre (SAC)',   true),
  (gen_random_uuid(), 'B1', 'LHC-D',                          true),
  (gen_random_uuid(), 'B2', 'New Sports Complex',              true),
  (gen_random_uuid(), 'C1', 'CSE Department',                  true),
  (gen_random_uuid(), 'C2', 'Silver Jubilee Auditorium (SJA)', true)
ON CONFLICT (code) DO NOTHING;

-- Route Stages (WHITE, MILK, DARK)
INSERT INTO route_stages (id, route, stage_number, location_1, location_2) VALUES
  -- WHITE route
  (gen_random_uuid(), 'WHITE', 1, 'A1', 'A2'),
  (gen_random_uuid(), 'WHITE', 2, 'B1', 'B2'),
  (gen_random_uuid(), 'WHITE', 3, 'C1', 'C2'),
  -- MILK route
  (gen_random_uuid(), 'MILK',  1, 'B1', 'B2'),
  (gen_random_uuid(), 'MILK',  2, 'C1', 'C2'),
  (gen_random_uuid(), 'MILK',  3, 'A1', 'A2'),
  -- DARK route
  (gen_random_uuid(), 'DARK',  1, 'C1', 'C2'),
  (gen_random_uuid(), 'DARK',  2, 'A1', 'A2'),
  (gen_random_uuid(), 'DARK',  3, 'B1', 'B2')
ON CONFLICT (route, stage_number) DO NOTHING;

-- Remedial Mappings
INSERT INTO remedial_mappings (id, route, failed_location, remedial_location) VALUES
  -- WHITE route
  (gen_random_uuid(), 'WHITE', 'B1', 'A1'),
  (gen_random_uuid(), 'WHITE', 'B2', 'A2'),
  (gen_random_uuid(), 'WHITE', 'C1', 'B1'),
  (gen_random_uuid(), 'WHITE', 'C2', 'B2'),
  -- MILK route
  (gen_random_uuid(), 'MILK',  'C1', 'B1'),
  (gen_random_uuid(), 'MILK',  'C2', 'B2'),
  (gen_random_uuid(), 'MILK',  'A1', 'C1'),
  (gen_random_uuid(), 'MILK',  'A2', 'C2'),
  -- DARK route
  (gen_random_uuid(), 'DARK',  'A1', 'C1'),
  (gen_random_uuid(), 'DARK',  'A2', 'C2'),
  (gen_random_uuid(), 'DARK',  'B1', 'A1'),
  (gen_random_uuid(), 'DARK',  'B2', 'A2')
ON CONFLICT (route, failed_location) DO NOTHING;

COMMIT;

-- =============================================================================
-- Reset and Seed Complete!
-- =============================================================================
