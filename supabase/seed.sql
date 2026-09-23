-- =============================================================================
-- Scotland Yard Round 1 — Configuration Seed Data
-- Task: TASK-007 (SLICE-001)
-- =============================================================================
--
-- Populates: locations, route_stages, remedial_mappings
-- All inserts are idempotent (ON CONFLICT DO NOTHING).
-- FK order is enforced: locations → route_stages → remedial_mappings.
--
-- DO NOT seed team data here. Teams are imported by Super Admin at event time.
-- DO NOT seed user accounts here. Accounts are provisioned by Super Admin.
--
-- To apply manually in the Supabase SQL editor, run this entire file.
-- To apply via CLI:  npx supabase db reset  (runs migrations then seed)
-- =============================================================================


-- ─── 1. Locations ─────────────────────────────────────────────────────────────
--
-- Six physical game stations on the NITK Surathkal campus.
-- Codes A1–C2 are used throughout the system as foreign keys.
-- Must be inserted before route_stages and remedial_mappings (FK order).

INSERT INTO locations (id, code, name, active) VALUES
  (gen_random_uuid(), 'A1', 'STEP',                            true),
  (gen_random_uuid(), 'A2', 'Student Activity Centre (SAC)',   true),
  (gen_random_uuid(), 'B1', 'LHC-D',                          true),
  (gen_random_uuid(), 'B2', 'New Sports Complex',              true),
  (gen_random_uuid(), 'C1', 'CSE Department',                  true),
  (gen_random_uuid(), 'C2', 'Silver Jubilee Auditorium (SJA)', true)
ON CONFLICT (code) DO NOTHING;


-- ─── 2. Route Stages ──────────────────────────────────────────────────────────
--
-- Maps each route × stage pair to the two locations teams must complete.
-- Teams may visit the two locations in either order within a stage.
--
-- Route  │ Stage 1     │ Stage 2     │ Stage 3
-- ───────┼─────────────┼─────────────┼─────────────
-- WHITE  │ A1 + A2     │ B1 + B2     │ C1 + C2
-- MILK   │ B1 + B2     │ C1 + C2     │ A1 + A2
-- DARK   │ C1 + C2     │ A1 + A2     │ B1 + B2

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


-- ─── 3. Remedial Mappings ─────────────────────────────────────────────────────
--
-- Positional rule: fail at position N of Stage K  →  remedial = position N of Stage K-1
-- Stage 1 failures have NO remedial (handled in application logic, not stored here).
--
-- Each route has 4 entries (Stage 2 pos-1, Stage 2 pos-2, Stage 3 pos-1, Stage 3 pos-2).
-- Total: 3 routes × 4 entries = 12 rows.
--
-- WHITE route:
--   Stage 2 pos-1  B1  → Stage 1 pos-1  A1
--   Stage 2 pos-2  B2  → Stage 1 pos-2  A2
--   Stage 3 pos-1  C1  → Stage 2 pos-1  B1
--   Stage 3 pos-2  C2  → Stage 2 pos-2  B2
--
-- MILK route:
--   Stage 2 pos-1  C1  → Stage 1 pos-1  B1
--   Stage 2 pos-2  C2  → Stage 1 pos-2  B2
--   Stage 3 pos-1  A1  → Stage 2 pos-1  C1
--   Stage 3 pos-2  A2  → Stage 2 pos-2  C2
--
-- DARK route:
--   Stage 2 pos-1  A1  → Stage 1 pos-1  C1
--   Stage 2 pos-2  A2  → Stage 1 pos-2  C2
--   Stage 3 pos-1  B1  → Stage 2 pos-1  A1
--   Stage 3 pos-2  B2  → Stage 2 pos-2  A2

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
