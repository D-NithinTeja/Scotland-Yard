-- Migration: 005_user_profiles.sql
-- Description: Create user_profiles table linking Supabase Auth users to
--              application roles and optional station assignments.
--              Includes RLS helper functions used by TASK-010/011/012.
-- Task: TASK-006 (SLICE-001)
-- Dependencies: 001_config_tables.sql (locations table for station FK)

-- =============================================================================
-- 1. user_profiles Table
-- =============================================================================
--
-- Extends auth.users with application-specific attributes.
-- Profiles are created EXPLICITLY by a Super Admin — never auto-created on sign-up.
-- Deleting the auth.users row cascades to delete the profile.

CREATE TABLE IF NOT EXISTS user_profiles (
    id               UUID PRIMARY KEY,
    role             TEXT        NOT NULL,
    assigned_station TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Links to Supabase Auth users table (managed by Supabase, always exists).
    -- ON DELETE CASCADE: revoking auth access removes the profile automatically.
    CONSTRAINT fk_user_profiles_auth_user
        FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Only the three supported roles are valid.
    -- FR-002: super_admin | pavilion_operator | location_operator
    CONSTRAINT chk_user_profiles_role
        CHECK (role IN ('super_admin', 'pavilion_operator', 'location_operator')),

    -- assigned_station must be a real location code.
    -- NULL is valid for super_admin and pavilion_operator.
    -- Application layer enforces NOT NULL for location_operator (TASK-009).
    CONSTRAINT fk_user_profiles_station
        FOREIGN KEY (assigned_station) REFERENCES locations(code)
);

-- Supports fast role lookups inside RLS policies (auth_role() below).
CREATE INDEX IF NOT EXISTS idx_user_profiles_role
    ON user_profiles(role);

-- Supports fast station lookups inside RLS policies (auth_station() below).
CREATE INDEX IF NOT EXISTS idx_user_profiles_station
    ON user_profiles(assigned_station)
    WHERE assigned_station IS NOT NULL;

-- =============================================================================
-- 2. RLS Helper Functions
-- =============================================================================
--
-- Called inside RLS policy USING / WITH CHECK clauses (TASK-010, TASK-011, TASK-012).
--
-- SECURITY DEFINER: runs as the function owner (postgres), so it can read
--   user_profiles regardless of the caller's own RLS restrictions.
-- STABLE: safe to cache within a single SQL statement.
-- SET search_path = public: prevents search-path injection attacks on
--   SECURITY DEFINER functions (recommended Supabase practice).
--
-- Usage examples in RLS policies:
--   USING (auth_role() = 'super_admin')
--   WITH CHECK (auth_role() = 'location_operator' AND auth_station() = location_code)

CREATE OR REPLACE FUNCTION auth_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM   user_profiles
    WHERE  id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION auth_station()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT assigned_station
    FROM   user_profiles
    WHERE  id = auth.uid()
$$;
