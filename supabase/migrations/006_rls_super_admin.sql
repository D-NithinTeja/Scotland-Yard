-- Migration: 006_rls_super_admin.sql
-- Description: Enable Row Level Security (RLS) on all application tables and
--              configure Super Admin policies + audit log immutability.
-- Task: TASK-010 (SLICE-002)
-- Dependencies: 001_config_tables.sql, 002_teams.sql, 003_operational_tables.sql,
--               004_audit_tables.sql, 005_user_profiles.sql

-- =============================================================================
-- 1. Enable Row Level Security on all 12 tables
-- =============================================================================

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

-- =============================================================================
-- 2. Super Admin Full Access Policies
-- =============================================================================
-- Super Admins have unrestricted access (FOR ALL) to all configuration,
-- operational, and administrative tables.

CREATE POLICY "super_admin_all" ON locations
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON route_stages
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON remedial_mappings
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON teams
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON game_attempts
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON location_completions
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON remedial_assignments
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON stage_transitions
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON card_replacements
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON anomaly_flags
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

CREATE POLICY "super_admin_all" ON user_profiles
    FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin');

-- Allow any authenticated volunteer/operator to view their own profile
CREATE POLICY "users_read_own_profile" ON user_profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid());

-- =============================================================================
-- 3. Audit Log Policies (Append-Only Immutability)
-- =============================================================================
-- RULE-011: Ordinary volunteers cannot modify or delete audit records.
-- Super Admin can view the audit log for dashboard and team timeline inspection.
-- All authenticated users can INSERT audit log entries.
-- NO UPDATE or DELETE policies exist for ANY role.
-- PostgreSQL RLS default-deny guarantees that UPDATE and DELETE will be rejected.

CREATE POLICY "super_admin_select_audit_log" ON audit_log
    FOR SELECT TO authenticated
    USING (auth_role() = 'super_admin');

CREATE POLICY "authenticated_insert_audit_log" ON audit_log
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);
