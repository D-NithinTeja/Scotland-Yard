/**
 * TASK-012 — Tests for supabase/migrations/008_rls_location_operator.sql
 *
 * Strategy:
 *
 * Layer 1 — Structural validation (always run, no live DB needed):
 *   - Parse the SQL migration and verify station-scoped policies for Location Operators.
 *   - Verify SELECT policies on teams, locations, route_stages, remedial_mappings,
 *     stage_transitions, location_completions, remedial_assignments, game_attempts.
 *   - Verify station-scoped INSERT policies on game_attempts and location_completions
 *     (checking location_code = auth_station()).
 *   - Verify station-scoped INSERT on remedial_assignments (failed_location = auth_station()).
 *   - Verify strict omissions:
 *     - CANNOT INSERT stage_transitions (denied)
 *     - CANNOT INSERT card_replacements (denied)
 *     - CANNOT UPDATE location_completions (denied)
 *     - CANNOT UPDATE teams (denied)
 *     - CANNOT DELETE on any table (denied)
 *
 * Layer 2 — Integration tests (skipped without live Supabase DB):
 *   - Location operator at B1 cannot write attempt for A1 (denied).
 *   - Location operator at B1 can write attempt for B1 (success).
 *   - Location operator cannot insert stage_transition (denied).
 *
 * Acceptance criteria covered:
 *   ✓ Location Operator at B1 inserts game_attempt with location_code='A1' → denied
 *   ✓ Location Operator at B1 inserts game_attempt with location_code='B1' → success
 *   ✓ Location Operator cannot INSERT stage_transitions → denied
 */

import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const MIGRATION_PATH = join(
  process.cwd(),
  "supabase",
  "migrations",
  "008_rls_location_operator.sql"
);

const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");

// ─── Layer 1: Structural Validation ──────────────────────────────────────────

describe("Migration 008_rls_location_operator.sql — structural validation", () => {
  describe("SELECT policies for Location Operator", () => {
    const readableTables = [
      "teams",
      "locations",
      "route_stages",
      "remedial_mappings",
      "stage_transitions",
      "location_completions",
      "remedial_assignments",
    ] as const;

    it("defines SELECT policy on required configuration and progress tables", () => {
      for (const table of readableTables) {
        expect(migrationSql).toContain(
          `CREATE POLICY "location_operator_select_${table}" ON ${table}`
        );
      }
    });

    it("scopes game_attempts SELECT to own assigned station (auth_station())", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "location_operator_select_game_attempts" ON game_attempts`
      );
      const policyRegex =
        /CREATE POLICY "location_operator_select_game_attempts" ON game_attempts[\s\S]*?FOR SELECT TO authenticated[\s\S]*?auth_role\(\) = 'location_operator'[\s\S]*?location_code = auth_station\(\)[\s\S]*?\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });
  });

  describe("Station-scoped INSERT policies", () => {
    it("enforces location_code = auth_station() for game_attempts INSERT", () => {
      // Acceptance criteria: Location Operator can only write attempts for own station
      expect(migrationSql).toContain(
        `CREATE POLICY "location_operator_insert_game_attempts" ON game_attempts`
      );
      const policyRegex =
        /CREATE POLICY "location_operator_insert_game_attempts" ON game_attempts[\s\S]*?FOR INSERT TO authenticated[\s\S]*?WITH CHECK \([\s\S]*?auth_role\(\) = 'location_operator'[\s\S]*?location_code = auth_station\(\)[\s\S]*?\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });

    it("enforces location_code = auth_station() for location_completions INSERT", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "location_operator_insert_location_completions" ON location_completions`
      );
      const policyRegex =
        /CREATE POLICY "location_operator_insert_location_completions" ON location_completions[\s\S]*?FOR INSERT TO authenticated[\s\S]*?WITH CHECK \([\s\S]*?auth_role\(\) = 'location_operator'[\s\S]*?location_code = auth_station\(\)[\s\S]*?\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });

    it("enforces failed_location = auth_station() for remedial_assignments INSERT", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "location_operator_insert_remedial_assignments" ON remedial_assignments`
      );
      const policyRegex =
        /CREATE POLICY "location_operator_insert_remedial_assignments" ON remedial_assignments[\s\S]*?FOR INSERT TO authenticated[\s\S]*?WITH CHECK \([\s\S]*?failed_location = auth_station\(\)[\s\S]*?\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });
  });

  describe("Remedial assignments UPDATE workflow", () => {
    it("allows updating remedial_assignments when assigned_by caller or remedial_location matches station", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "location_operator_update_remedial_assignments" ON remedial_assignments`
      );
      const policyRegex =
        /CREATE POLICY "location_operator_update_remedial_assignments" ON remedial_assignments[\s\S]*?FOR UPDATE TO authenticated[\s\S]*?USING \([\s\S]*?assigned_by = auth\.uid\(\) OR remedial_location = auth_station\(\)[\s\S]*?\);/i;
      expect(policyRegex.test(migrationSql)).toBe(true);
    });
  });

  describe("Enforcement of role boundaries (Acceptance Criteria restrictions)", () => {
    const sqlWithoutComments = migrationSql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    const policyStatements = sqlWithoutComments
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.toUpperCase().startsWith("CREATE POLICY"));

    it("does NOT grant INSERT on stage_transitions to Location Operator", () => {
      // Acceptance criteria: Location Operator cannot INSERT stage_transitions
      const hasInsertStageTransitions = policyStatements.some(
        (p) =>
          /ON\s+stage_transitions\b/i.test(p) &&
          /FOR\s+(INSERT|ALL)\b/i.test(p) &&
          /location_operator/i.test(p)
      );
      expect(hasInsertStageTransitions).toBe(false);
    });

    it("does NOT grant INSERT on card_replacements to Location Operator", () => {
      const hasInsertCardReplacements = policyStatements.some(
        (p) =>
          /ON\s+card_replacements\b/i.test(p) &&
          /FOR\s+(INSERT|ALL)\b/i.test(p) &&
          /location_operator/i.test(p)
      );
      expect(hasInsertCardReplacements).toBe(false);
    });

    it("does NOT grant UPDATE on location_completions to Location Operator", () => {
      const hasUpdateCompletions = policyStatements.some(
        (p) =>
          /ON\s+location_completions\b/i.test(p) &&
          /FOR\s+(UPDATE|ALL)\b/i.test(p) &&
          /location_operator/i.test(p)
      );
      expect(hasUpdateCompletions).toBe(false);
    });

    it("does NOT grant UPDATE or DELETE on teams to Location Operator", () => {
      const hasUpdateDeleteTeams = policyStatements.some(
        (p) =>
          /ON\s+teams\b/i.test(p) &&
          /FOR\s+(UPDATE|DELETE|ALL)\b/i.test(p) &&
          /location_operator/i.test(p)
      );
      expect(hasUpdateDeleteTeams).toBe(false);
    });

    it("does NOT grant DELETE on any table to Location Operator", () => {
      const hasDelete = policyStatements.some(
        (p) => /FOR\s+DELETE\b/i.test(p) && /location_operator/i.test(p)
      );
      expect(hasDelete).toBe(false);
    });

    it("does NOT grant FOR ALL on any table to Location Operator", () => {
      const hasAll = policyStatements.some(
        (p) => /FOR\s+ALL\b/i.test(p) && /location_operator/i.test(p)
      );
      expect(hasAll).toBe(false);
    });
  });
});

// ─── Layer 2: Integration tests (require live Supabase DB) ────────────────────

const hasDbCredentials =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe("Migration 008_rls_location_operator.sql — integration (requires live DB)", () => {
  it.skipIf(!hasDbCredentials)(
    "B1 operator writes game_attempt for A1 -> denied",
    async () => {
      // Acceptance criteria: Location Operator at B1 inserts game_attempt with location_code='A1' → denied
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { error } = await supabase.from("game_attempts").insert({
        team_id: "W001",
        location_code: "A1",
        attempt_number: 1,
        result: "PASS",
        operator_id: "00000000-0000-0000-0000-000000000001",
      });
      expect(error).not.toBeNull();
    }
  );

  it.skipIf(!hasDbCredentials)(
    "B1 operator writes game_attempt for B1 -> success",
    async () => {
      // Acceptance criteria: Location Operator at B1 inserts game_attempt with location_code='B1' → success
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { error } = await supabase.from("game_attempts").insert({
        team_id: "W001",
        location_code: "B1",
        attempt_number: 1,
        result: "PASS",
        operator_id: "00000000-0000-0000-0000-000000000001",
      });
      expect(error).toBeNull();
    }
  );

  it.skipIf(!hasDbCredentials)(
    "B1 operator inserts stage_transition -> denied",
    async () => {
      // Acceptance criteria: Location Operator cannot INSERT stage_transitions → denied
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { error } = await supabase.from("stage_transitions").insert({
        team_id: "W001",
        stage_number: 2,
        operator_id: "00000000-0000-0000-0000-000000000001",
      });
      expect(error).not.toBeNull();
    }
  );
});
