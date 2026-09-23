-- Migration: 011_remedial_assignments_unique_index.sql
-- Description: Partial unique index to enforce at most one PENDING remedial assignment per team per failed location
-- Task: TASK-025 (SLICE-004)
-- Requirements: FR-023, FR-024, FR-036, FR-049, FR-053, RULE-004, RULE-013, RULE-014

CREATE UNIQUE INDEX IF NOT EXISTS uq_remedial_assignments_pending
ON remedial_assignments (team_id, failed_location)
WHERE status = 'PENDING';
