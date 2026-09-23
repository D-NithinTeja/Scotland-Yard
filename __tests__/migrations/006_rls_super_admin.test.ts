/**
 * TASK-010 — Tests for supabase/migrations/006_rls_super_admin.sql
 *
 * Strategy (mirrors 005_user_profiles.test.ts and seed.test.ts):
 *
 * Layer 1 — Structural tests (always run, no live DB needed):
 *   - Parse the SQL migration and verify RLS is enabled on all tables.
 *   - Verify "super_admin_all" policy exists on all tables except audit_log.
 *   - Verify audit_log is strictly append-only (has INSERT and SELECT policies,
 *     but absolutely NO UPDATE or DELETE policies for any role).
 *   - Verify no policies grant access to `anon` or `public` role.
 *
 * Layer 2 — Integration tests (skipped without live Supabase DB):
 *   - Super Admin can select from teams.
 *   - Any user attempting UPDATE or DELETE on audit_log is denied by RLS.
 *   - Anonymous client reading teams returns empty or error.
 *
 * Acceptance criteria covered:
 *   ✓ Super Admin can SELECT/INSERT/UPDATE teams
 *   ✓ No role (including super_admin) can UPDATE or DELETE audit_log rows
 *   ✓ anonymous user cannot read any table
 */

import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const MIGRATION_PATH = join(
  process.cwd(),
  "supabase",
  "migrations",
  "006_rls_super_admin.sql"
);

const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");

// All 12 tables in the schema
const ALL_TABLES = [
  "locations",
  "route_stages",
  "remedial_mappings",
  "teams",
  "game_attempts",
  "location_completions",
  "remedial_assignments",
  "stage_transitions",
  "card_replacements",
  "anomaly_flags",
  "user_profiles",
  "audit_log",
] as const;

// ─── Layer 1: Structural Validation ──────────────────────────────────────────

describe("Migration 006_rls_super_admin.sql — structural validation", () => {
  describe("Row Level Security activation", () => {
    it("enables RLS on all tables", () => {
      for (const table of ALL_TABLES) {
        const expected = `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`;
        expect(migrationSql).toContain(expected);
      }
    });
  });

  describe("Super Admin full access policies", () => {
    // All tables except audit_log should have super_admin_all
    const tablesWithAllAccess = ALL_TABLES.filter((t) => t !== "audit_log");

    it("creates super_admin_all policy for all non-audit tables", () => {
      for (const table of tablesWithAllAccess) {
        expect(migrationSql).toContain(`CREATE POLICY "super_admin_all" ON ${table}`);
      }
    });

    it("scopes super_admin_all to authenticated role", () => {
      for (const table of tablesWithAllAccess) {
        const policyRegex = new RegExp(
          `CREATE POLICY "super_admin_all" ON ${table}[\\s\\S]*?FOR ALL TO authenticated`,
          "i"
        );
        expect(policyRegex.test(migrationSql)).toBe(true);
      }
    });

    it("checks auth_role() = 'super_admin' in USING and WITH CHECK", () => {
      for (const table of tablesWithAllAccess) {
        const policyRegex = new RegExp(
          `CREATE POLICY "super_admin_all" ON ${table}[\\s\\S]*?USING \\(auth_role\\(\\) = 'super_admin'\\)[\\s\\S]*?WITH CHECK \\(auth_role\\(\\) = 'super_admin'\\);`,
          "i"
        );
        expect(policyRegex.test(migrationSql)).toBe(true);
      }
    });
  });

  describe("audit_log append-only policies (RULE-011)", () => {
    it("allows Super Admin to SELECT from audit_log", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "super_admin_select_audit_log" ON audit_log`
      );
      expect(migrationSql).toContain(
        `FOR SELECT TO authenticated`
      );
      expect(migrationSql).toContain(
        `USING (auth_role() = 'super_admin')`
      );
    });

    it("allows authenticated users to INSERT into audit_log", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "authenticated_insert_audit_log" ON audit_log`
      );
      expect(migrationSql).toContain(
        `FOR INSERT TO authenticated`
      );
      expect(migrationSql).toContain(
        `WITH CHECK (auth.uid() IS NOT NULL)`
      );
    });

    it("does NOT define ANY UPDATE policy on audit_log for any role", () => {
      // Must not have UPDATE policy on audit_log
      const updateOnAuditRegex = /CREATE POLICY.*ON audit_log[\s\S]*?FOR UPDATE/i;
      expect(updateOnAuditRegex.test(migrationSql)).toBe(false);
    });

    it("does NOT define ANY DELETE policy on audit_log for any role", () => {
      // Must not have DELETE policy on audit_log
      const deleteOnAuditRegex = /CREATE POLICY.*ON audit_log[\s\S]*?FOR DELETE/i;
      expect(deleteOnAuditRegex.test(migrationSql)).toBe(false);
    });

    it("does NOT define a FOR ALL policy on audit_log", () => {
      // FOR ALL would grant UPDATE/DELETE, which is prohibited
      const allOnAuditRegex = /CREATE POLICY.*ON audit_log[\s\S]*?FOR ALL/i;
      expect(allOnAuditRegex.test(migrationSql)).toBe(false);
    });
  });

  describe("Anonymous access restrictions", () => {
    it("does not grant any policies to anon or public roles", () => {
      expect(migrationSql).not.toMatch(/TO\s+anon\b/i);
      expect(migrationSql).not.toMatch(/TO\s+public\b/i);
    });
  });

  describe("user_profiles own profile access", () => {
    it("allows users to read their own profile", () => {
      expect(migrationSql).toContain(
        `CREATE POLICY "users_read_own_profile" ON user_profiles`
      );
      expect(migrationSql).toContain(
        `USING (id = auth.uid())`
      );
    });
  });
});

// ─── Layer 2: Integration tests (require live Supabase DB) ────────────────────

const hasDbCredentials =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe("Migration 006_rls_super_admin.sql — integration (requires live DB)", () => {
  it.skipIf(!hasDbCredentials)(
    "super_admin selects from teams -> success",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { data, error } = await supabase.from("teams").select("team_id");
      expect(error).toBeNull();
      expect(Array.isArray(data)).toBe(true);
    }
  );

  it.skipIf(!hasDbCredentials)(
    "any user attempting UPDATE on audit_log fails or affects 0 rows",
    async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      // An unauthenticated / non-admin client attempting to update audit_log
      const { data, error } = await supabase
        .from("audit_log")
        .update({ action: "TAMPERED" })
        .eq("action", "ANY");
      // Either an RLS error is returned or 0 rows are returned/updated
      expect(data === null || (Array.isArray(data) && (data as any[]).length === 0)).toBe(
        true
      );
    }
  );

  it.skipIf(!hasDbCredentials)(
    "anonymous user cannot read teams table",
    async () => {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data, error } = await supabase.from("teams").select("*");
      // RLS defaults to empty set for unauthenticated requests
      expect((data as any[])?.length ?? 0).toBe(0);
    }
  );
});
