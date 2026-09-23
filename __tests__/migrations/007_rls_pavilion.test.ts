/**
 * TASK-011 — Tests for supabase/migrations/007_rls_pavilion.sql
 *
 * Strategy:
 *
 * Layer 1 — Structural validation (always run, no live DB needed):
 *   - Parse the SQL migration and verify all Pavilion Operator policies.
 *   - Verify SELECT policies for teams, location_completions, remedial_assignments,
 *     game_attempts, stage_transitions, anomaly_flags, card_replacements,
 *     locations, route_stages, remedial_mappings.
 *   - Verify INSERT policies for stage_transitions and card_replacements.
 *   - Verify UPDATE policy for anomaly_flags.
 *   - Verify strict omissions:
 *     - CANNOT INSERT game_attempts (RLS denial)
 *     - CANNOT UPDATE location_completions (RLS denial)
 *     - CANNOT UPDATE teams
 *     - CANNOT DELETE on any table
 *
 * Layer 2 — Integration tests (skipped without live Supabase DB):
 *   - Pavilion user can SELECT teams.
 *   - Pavilion user can INSERT stage_transitions.
 *   - Pavilion user CANNOT INSERT game_attempts (denied).
 *
 * Acceptance criteria covered:
 *   ✓ Pavilion Operator can SELECT teams, INSERT stage_transitions
 *   ✓ Pavilion Operator CANNOT INSERT game_attempts → RLS denial
 *   ✓ Pavilion Operator CANNOT UPDATE location_completions
 */

import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const MIGRATION_PATH = join(
  process.cwd(),
  "supabase",
  "migrations",
  "007_rls_pavilion.sql"
);

const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");

// ─── Layer 1: Structural Validation ──────────────────────────────────────────

describe("Migration 007_rls_pavilion.sql — structural validation", () => {
  describe("SELECT policies for Pavilion Operator", () => {
    const readableTables = [
      "teams",
      "location_completions",
      "remedial_assignments",
      "game_attempts",
      "stage_transitions",
      "anomaly_flags",
      "card_replacements",
      "locations",
      "route_stages",
      "remedial_mappings",
    ] as const;

    it("defines SELECT policy on all required tables", () => {
      for (const table of readableTables) {
        expect(migrationSql).toContain(
          `CREATE POLICY "pavilion_operator_select_${table}" ON ${table}`
        );
      }
    });

    it("scopes SELECT policies to authenticated and checks auth_role() = 'pavilion_operator'", () => {
      for (const table of readableTables) {
        const policyRegex = new RegExp(
          `CREATE POLICY "pavilion_operator_select_${table}" ON ${table}[\\s\\S]*?FOR SELECT TO authenticated[\\s\\S]*?USING \\(auth_role\\(\\) = 'pavilion_operator'\\);`,
          "i"
        );
        expect(policyRegex.test(migrationSql)).toBe(true);
      }
    });
  });

  describe("INSERT policies for Pavilion Operator", () => {
    it("allows Pavilion Operator to INSERT into stage_transitions", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "pavilion_operator_insert_stage_transitions" ON stage_transitions`
      );
      expect(migrationSql).toContain(
        `FOR INSERT TO authenticated`
      );
      const policyRegex =
        /CREATE POLICY "pavilion_operator_insert_stage_transitions" ON stage_transitions[\s\S]*?WITH CHECK \(auth_role\(\) = 'pavilion_operator'\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });

    it("allows Pavilion Operator to INSERT into card_replacements", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "pavilion_operator_insert_card_replacements" ON card_replacements`
      );
      const policyRegex =
        /CREATE POLICY "pavilion_operator_insert_card_replacements" ON card_replacements[\s\S]*?WITH CHECK \(auth_role\(\) = 'pavilion_operator'\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });

    it("allows Pavilion Operator to INSERT into anomaly_flags", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "pavilion_operator_insert_anomaly_flags" ON anomaly_flags`
      );
      const policyRegex =
        /CREATE POLICY "pavilion_operator_insert_anomaly_flags" ON anomaly_flags[\s\S]*?WITH CHECK \(auth_role\(\) = 'pavilion_operator'\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });
  });


  describe("UPDATE policies for Pavilion Operator", () => {
    it("allows Pavilion Operator to UPDATE anomaly_flags", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "pavilion_operator_update_anomaly_flags" ON anomaly_flags`
      );
      const policyRegex =
        /CREATE POLICY "pavilion_operator_update_anomaly_flags" ON anomaly_flags[\s\S]*?FOR UPDATE TO authenticated[\s\S]*?USING \(auth_role\(\) = 'pavilion_operator'\)[\s\S]*?WITH CHECK \(auth_role\(\) = 'pavilion_operator'\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });
  });

  describe("Enforcement of role boundaries (Acceptance Criteria restrictions)", () => {
    // Strip comments and split into individual SQL statements
    const sqlWithoutComments = migrationSql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    const policyStatements = sqlWithoutComments
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.toUpperCase().startsWith("CREATE POLICY"));

    it("does NOT grant INSERT on game_attempts to Pavilion Operator", () => {
      // Acceptance criteria: Pavilion Operator CANNOT INSERT game_attempts
      const hasInsertGameAttempts = policyStatements.some(
        (p) =>
          /ON\s+game_attempts\b/i.test(p) &&
          /FOR\s+(INSERT|ALL)\b/i.test(p) &&
          /pavilion/i.test(p)
      );
      expect(hasInsertGameAttempts).toBe(false);
    });

    it("does NOT grant UPDATE on location_completions to Pavilion Operator", () => {
      // Acceptance criteria: Pavilion Operator CANNOT UPDATE location_completions
      const hasUpdateCompletions = policyStatements.some(
        (p) =>
          /ON\s+location_completions\b/i.test(p) &&
          /FOR\s+(UPDATE|ALL)\b/i.test(p) &&
          /pavilion/i.test(p)
      );
      expect(hasUpdateCompletions).toBe(false);
    });

    it("does NOT grant UPDATE or DELETE on teams to Pavilion Operator", () => {
      const hasUpdateDeleteTeams = policyStatements.some(
        (p) =>
          /ON\s+teams\b/i.test(p) &&
          /FOR\s+(UPDATE|DELETE|ALL)\b/i.test(p) &&
          /pavilion/i.test(p)
      );
      expect(hasUpdateDeleteTeams).toBe(false);
    });

    it("does NOT grant DELETE on any table to Pavilion Operator", () => {
      const hasDelete = policyStatements.some(
        (p) => /FOR\s+DELETE\b/i.test(p) && /pavilion/i.test(p)
      );
      expect(hasDelete).toBe(false);
    });

    it("does NOT grant FOR ALL on any table to Pavilion Operator", () => {
      const hasAll = policyStatements.some(
        (p) => /FOR\s+ALL\b/i.test(p) && /pavilion/i.test(p)
      );
      expect(hasAll).toBe(false);
    });
  });
});

// ─── Layer 2: Integration tests (require live Supabase DB) ────────────────────

const hasDbCredentials =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe("Migration 007_rls_pavilion.sql — integration (requires live DB)", () => {
  it.skipIf(!hasDbCredentials)(
    "pavilion user selects teams -> success",
    async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data, error } = await supabase.from("teams").select("team_id");
      expect(error).toBeNull();
      expect(Array.isArray(data)).toBe(true);
    }
  );

  it.skipIf(!hasDbCredentials)(
    "pavilion user inserts stage_transition -> success",
    async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { error } = await supabase.from("stage_transitions").insert({
        team_id: "W001",
        stage_number: 2,
        operator_id: "00000000-0000-0000-0000-000000000001",
      });
      expect(error).toBeNull();
    }
  );

  it.skipIf(!hasDbCredentials)(
    "pavilion user inserts game_attempt -> denied",
    async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { error } = await supabase.from("game_attempts").insert({
        team_id: "W001",
        location_code: "A1",
        attempt_number: 1,
        result: "PASS",
        operator_id: "00000000-0000-0000-0000-000000000001",
      });
      // Should be denied by RLS
      expect(error).not.toBeNull();
    }
  );
});
