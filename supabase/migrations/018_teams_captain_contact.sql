-- Migration: 018_teams_captain_contact.sql
-- Description: Add optional captain_phone and captain_email columns to teams table.
-- Supports Super Admin team management and participant communication.

ALTER TABLE teams ADD COLUMN IF NOT EXISTS captain_phone TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS captain_email TEXT;
