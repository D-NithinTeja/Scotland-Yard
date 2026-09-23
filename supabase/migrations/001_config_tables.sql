-- Migration: 001_config_tables.sql
-- Description: Create configuration tables for Scotland Yard Round 1:
--              locations, route_stages, and remedial_mappings.
-- Task: TASK-002 (SLICE-001)

-- 1. Locations Table
-- Represents physical game stations on campus (e.g., A1, A2, B1, B2, C1, C2).
CREATE TABLE IF NOT EXISTS locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_locations_code UNIQUE (code)
);

-- 2. Route Stages Table
-- Maps each route (WHITE, MILK, DARK) and stage (1, 2, 3) to two specific locations.
CREATE TABLE IF NOT EXISTS route_stages (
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

CREATE INDEX IF NOT EXISTS idx_route_stages_location_1 ON route_stages(location_1);
CREATE INDEX IF NOT EXISTS idx_route_stages_location_2 ON route_stages(location_2);

-- 3. Remedial Mappings Table
-- Defines deterministic remedial location assignments for Stage 2 and 3 failures.
CREATE TABLE IF NOT EXISTS remedial_mappings (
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

CREATE INDEX IF NOT EXISTS idx_remedial_mappings_failed ON remedial_mappings(failed_location);
CREATE INDEX IF NOT EXISTS idx_remedial_mappings_remedial ON remedial_mappings(remedial_location);
