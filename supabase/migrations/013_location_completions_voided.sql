-- Migration: 013_location_completions_voided.sql
-- Description: Adds 'voided' column to location_completions to support audit-compliant soft removal
-- Task: TASK-035 (SLICE-006)

ALTER TABLE location_completions
ADD COLUMN IF NOT EXISTS voided BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_location_completions_voided
ON location_completions(voided);
