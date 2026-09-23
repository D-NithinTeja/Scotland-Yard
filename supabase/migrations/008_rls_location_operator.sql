-- Migration: 008_rls_location_operator.sql
-- Description: Define station-scoped Row Level Security (RLS) policies for Location Operators.
--              Enforces that writes to game_attempts and location_completions
--              are strictly restricted to the operator's assigned station (auth_station()).
-- Task: TASK-012 (SLICE-002)
-- Dependencies: 005_user_profiles.sql (auth_station()), 006_rls_super_admin.sql, 007_rls_pavilion.sql

-- =============================================================================
-- 1. SELECT Policies for Location Operators
-- =============================================================================
-- Location Operators need read access to team identities, route configuration,
-- stage transitions, and existing completions to evaluate team eligibility.

CREATE POLICY "location_operator_select_teams" ON teams
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_locations" ON locations
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_route_stages" ON route_stages
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_remedial_mappings" ON remedial_mappings
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_stage_transitions" ON stage_transitions
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_location_completions" ON location_completions
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

CREATE POLICY "location_operator_select_remedial_assignments" ON remedial_assignments
    FOR SELECT TO authenticated
    USING (auth_role() = 'location_operator');

-- Location Operators can view game attempts at their own assigned station
CREATE POLICY "location_operator_select_game_attempts" ON game_attempts
    FOR SELECT TO authenticated
    USING (
        auth_role() = 'location_operator'
        AND location_code = auth_station()
    );

-- =============================================================================
-- 2. INSERT Policies (Station-Scoped)
-- =============================================================================
-- Location Operators can only write attempts and completions for their assigned station.
-- FR-005, FR-009, RULE-011

CREATE POLICY "location_operator_insert_game_attempts" ON game_attempts
    FOR INSERT TO authenticated
    WITH CHECK (
        auth_role() = 'location_operator'
        AND location_code = auth_station()
    );

CREATE POLICY "location_operator_insert_location_completions" ON location_completions
    FOR INSERT TO authenticated
    WITH CHECK (
        auth_role() = 'location_operator'
        AND location_code = auth_station()
    );

CREATE POLICY "location_operator_insert_remedial_assignments" ON remedial_assignments
    FOR INSERT TO authenticated
    WITH CHECK (
        auth_role() = 'location_operator'
        AND failed_location = auth_station()
        AND assigned_by = auth.uid()
    );

-- =============================================================================
-- 3. UPDATE Policies (Station-Scoped Remedial Workflow)
-- =============================================================================
-- Location Operators can update remedial assignments either if they assigned it
-- or if the remedial task is being executed at their assigned station.

CREATE POLICY "location_operator_update_remedial_assignments" ON remedial_assignments
    FOR UPDATE TO authenticated
    USING (
        auth_role() = 'location_operator'
        AND (assigned_by = auth.uid() OR remedial_location = auth_station())
    )
    WITH CHECK (
        auth_role() = 'location_operator'
        AND (assigned_by = auth.uid() OR remedial_location = auth_station())
    );

-- Prohibited for Location Operators (enforced by omission of policies):
--   - NO INSERT on stage_transitions (only Pavilion Operators release stages)
--   - NO INSERT on card_replacements (only Pavilion Operators issue replacement cards)
--   - NO UPDATE/DELETE on location_completions (game results cannot be edited)
--   - NO UPDATE/DELETE on teams (only Super Admin modifies teams)
--   - NO DELETE on any table
--   - NO UPDATE/DELETE on audit_log
