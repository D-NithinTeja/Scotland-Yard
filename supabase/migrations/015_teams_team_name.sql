-- Migration: 015_teams_team_name.sql
-- Description: Add optional team_name column to teams table for human-readable display.
-- Supports human-readable Team Name alongside Team ID across the application.

ALTER TABLE teams ADD COLUMN IF NOT EXISTS team_name TEXT;
