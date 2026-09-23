-- Migration: 007_rls_pavilion.sql
-- Description: Define Row Level Security (RLS) policies for Pavilion Operators.
--              Grants read access to team progress and operational state,
--              scoped write access for stage release, card replacement, and flag resolution.
-- Task: TASK-011 (SLICE-002)
-- Dependencies: 006_rls_super_admin.sql

-- =============================================================================
-- 1. SELECT Policies for Pavilion Operators
-- =============================================================================
-- Pavilion Operators need full visibility of team progress, station completions,
-- attempts, remedial assignments, stage transitions, and anomaly flags to verify
-- physical cards against DB state and release stages.

CREATE POLICY "pavilion_operator_select_teams" ON teams
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_location_completions" ON location_completions
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_remedial_assignments" ON remedial_assignments
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_game_attempts" ON game_attempts
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_stage_transitions" ON stage_transitions
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_anomaly_flags" ON anomaly_flags
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_card_replacements" ON card_replacements
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_locations" ON locations
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_route_stages" ON route_stages
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_select_remedial_mappings" ON remedial_mappings
    FOR SELECT TO authenticated
    USING (auth_role() = 'pavilion_operator');

-- =============================================================================
-- 2. INSERT Policies for Pavilion Operators
-- =============================================================================
-- Pavilion Operators can:
--   - Record stage transitions (FR-032: release stage 2 or 3)
--   - Issue replacement cards (FR-033: lost/damaged cards)
-- Note: audit_log INSERT is already granted to all authenticated users in 006.

CREATE POLICY "pavilion_operator_insert_stage_transitions" ON stage_transitions
    FOR INSERT TO authenticated
    WITH CHECK (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_insert_card_replacements" ON card_replacements
    FOR INSERT TO authenticated
    WITH CHECK (auth_role() = 'pavilion_operator');

CREATE POLICY "pavilion_operator_insert_anomaly_flags" ON anomaly_flags
    FOR INSERT TO authenticated
    WITH CHECK (auth_role() = 'pavilion_operator');


-- =============================================================================
-- 3. UPDATE Policies for Pavilion Operators
-- =============================================================================
-- Pavilion Operators can resolve anomaly flags (e.g., mark card discrepancies resolved).
-- Application layer ensures only resolved, resolved_by, and resolved_at are modified.

CREATE POLICY "pavilion_operator_update_anomaly_flags" ON anomaly_flags
    FOR UPDATE TO authenticated
    USING (auth_role() = 'pavilion_operator')
    WITH CHECK (auth_role() = 'pavilion_operator');

-- Prohibited for Pavilion Operators (enforced by omission of policies):
--   - NO INSERT/UPDATE/DELETE on game_attempts (only Location Operators at station write attempts)
--   - NO UPDATE/DELETE on location_completions (game results cannot be changed)
--   - NO UPDATE/DELETE on teams (only Super Admin can edit teams)
--   - NO DELETE on any table
--   - NO UPDATE/DELETE on audit_log
