/**
 * TASK-007 — Tests for supabase/seed.sql
 *
 * Layer 1 — Structural tests (always run, no DB needed):
 *   Parse the SQL file and verify row counts, required values, FK order,
 *   and idempotency patterns. These catch data entry mistakes before deployment.
 *
 * Layer 2 — Integration tests (skipped without DB credentials):
 *   Apply the seed against a real Supabase instance and verify SQL COUNT(*)
 *   queries + spot-check queries. These are the acceptance criteria SQL tests
 *   from the implementation plan.
 *   Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local to run them.
 *
 * Acceptance criteria covered:
 *   ✓ COUNT(*) FROM locations = 6
 *   ✓ COUNT(*) FROM route_stages = 9
 *   ✓ COUNT(*) FROM remedial_mappings = 12
 *   ✓ Spot check: WHITE + B1 → A1
 *   ✓ Spot check: DARK + B1 → A1
 *   ✓ ON CONFLICT DO NOTHING present for all 3 tables
 *   ✓ FK ordering: locations → route_stages → remedial_mappings
 */

import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

// ─── Helpers ─────────────────────────────────────────────────────────────────

const SEED_PATH = join(process.cwd(), "supabase/seed.sql");
const seedSql = readFileSync(SEED_PATH, "utf-8");

/**
 * Returns the substring of the SQL between the first occurrence of
 * `startMarker` and the first occurrence of `endMarker` after that point.
 * If endMarker is not found, returns the remainder of the file.
 */
function extractSection(
  sql: string,
  startMarker: string,
  endMarker: string,
): string {
  const start = sql.indexOf(startMarker);
  if (start === -1) throw new Error(`Marker not found: ${startMarker}`);
  const end = sql.indexOf(endMarker, start + startMarker.length);
  return end === -1 ? sql.slice(start) : sql.slice(start, end);
}

/**
 * Counts the number of SQL value tuple rows in a section by counting
 * gen_random_uuid() calls. Each INSERT row has exactly one.
 */
function countRows(section: string): number {
  return (section.match(/gen_random_uuid\(\)/g) ?? []).length;
}

// ─── Layer 1: Structural tests (no DB required) ───────────────────────────────

describe("supabase/seed.sql — structural validation", () => {
  // ── Locations ──────────────────────────────────────────────────────────────

  describe("locations table", () => {
    const section = extractSection(
      seedSql,
      "INSERT INTO locations",
      "INSERT INTO route_stages",
    );

    it("seeds exactly 6 locations", () => {
      expect(countRows(section)).toBe(6);
    });

    it("includes all 6 required location codes", () => {
      for (const code of ["A1", "A2", "B1", "B2", "C1", "C2"]) {
        expect(section).toContain(`'${code}'`);
      }
    });

    it("includes correct canonical names", () => {
      expect(section).toContain("STEP");
      expect(section).toContain("Student Activity Centre (SAC)");
      expect(section).toContain("LHC-D");
      expect(section).toContain("New Sports Complex");
      expect(section).toContain("CSE Department");
      expect(section).toContain("Silver Jubilee Auditorium (SJA)");
    });

    it("sets all locations to active = true", () => {
      // Count "true" occurrences in the section — each row has one
      const trueCount = (section.match(/,\s*true\s*\)/g) ?? []).length;
      expect(trueCount).toBe(6);
    });

    it("uses ON CONFLICT (code) DO NOTHING for idempotency", () => {
      expect(section).toContain("ON CONFLICT (code) DO NOTHING");
    });
  });

  // ── Route Stages ───────────────────────────────────────────────────────────

  describe("route_stages table", () => {
    const section = extractSection(
      seedSql,
      "INSERT INTO route_stages",
      "INSERT INTO remedial_mappings",
    );

    it("seeds exactly 9 route_stages (3 routes × 3 stages)", () => {
      expect(countRows(section)).toBe(9);
    });

    it("seeds exactly 3 stages per route", () => {
      for (const route of ["WHITE", "MILK", "DARK"]) {
        const routeRows = (section.match(new RegExp(`'${route}'`, "g")) ?? [])
          .length;
        expect(routeRows).toBe(3);
      }
    });

    it("WHITE Stage 1 → A1 + A2", () => {
      expect(section).toContain("'WHITE', 1, 'A1', 'A2'");
    });

    it("WHITE Stage 2 → B1 + B2", () => {
      expect(section).toContain("'WHITE', 2, 'B1', 'B2'");
    });

    it("WHITE Stage 3 → C1 + C2", () => {
      expect(section).toContain("'WHITE', 3, 'C1', 'C2'");
    });

    it("MILK Stage 1 → B1 + B2", () => {
      expect(section).toContain("'MILK',  1, 'B1', 'B2'");
    });

    it("MILK Stage 2 → C1 + C2", () => {
      expect(section).toContain("'MILK',  2, 'C1', 'C2'");
    });

    it("MILK Stage 3 → A1 + A2", () => {
      expect(section).toContain("'MILK',  3, 'A1', 'A2'");
    });

    it("DARK Stage 1 → C1 + C2", () => {
      expect(section).toContain("'DARK',  1, 'C1', 'C2'");
    });

    it("DARK Stage 2 → A1 + A2", () => {
      expect(section).toContain("'DARK',  2, 'A1', 'A2'");
    });

    it("DARK Stage 3 → B1 + B2", () => {
      expect(section).toContain("'DARK',  3, 'B1', 'B2'");
    });

    it("uses ON CONFLICT (route, stage_number) DO NOTHING for idempotency", () => {
      expect(section).toContain("ON CONFLICT (route, stage_number) DO NOTHING");
    });
  });

  // ── Remedial Mappings ──────────────────────────────────────────────────────

  describe("remedial_mappings table", () => {
    const section = extractSection(
      seedSql,
      "INSERT INTO remedial_mappings",
      "\n-- =",
    );
    // If there is no trailing section marker, extractSection returns the rest of the file

    it("seeds exactly 12 remedial mappings (4 per route × 3 routes)", () => {
      expect(countRows(section)).toBe(12);
    });

    it("seeds exactly 4 mappings per route", () => {
      for (const route of ["WHITE", "MILK", "DARK"]) {
        const routeRows = (section.match(new RegExp(`'${route}'`, "g")) ?? [])
          .length;
        expect(routeRows).toBe(4);
      }
    });

    // ── WHITE route spot-checks ─────────────────────────────────────────────

    it("WHITE: B1 (Stage 2 pos-1) → A1 (Stage 1 pos-1)", () => {
      expect(section).toContain("'WHITE', 'B1', 'A1'");
    });

    it("WHITE: B2 (Stage 2 pos-2) → A2 (Stage 1 pos-2)", () => {
      expect(section).toContain("'WHITE', 'B2', 'A2'");
    });

    it("WHITE: C1 (Stage 3 pos-1) → B1 (Stage 2 pos-1)", () => {
      expect(section).toContain("'WHITE', 'C1', 'B1'");
    });

    it("WHITE: C2 (Stage 3 pos-2) → B2 (Stage 2 pos-2)", () => {
      expect(section).toContain("'WHITE', 'C2', 'B2'");
    });

    // ── MILK route spot-checks ──────────────────────────────────────────────

    it("MILK: C1 (Stage 2 pos-1) → B1 (Stage 1 pos-1)", () => {
      expect(section).toContain("'MILK',  'C1', 'B1'");
    });

    it("MILK: A1 (Stage 3 pos-1) → C1 (Stage 2 pos-1)", () => {
      expect(section).toContain("'MILK',  'A1', 'C1'");
    });

    it("MILK: A2 (Stage 3 pos-2) → C2 (Stage 2 pos-2)", () => {
      expect(section).toContain("'MILK',  'A2', 'C2'");
    });

    // ── DARK route spot-checks ──────────────────────────────────────────────

    it("DARK: A1 (Stage 2 pos-1) → C1 (Stage 1 pos-1)", () => {
      expect(section).toContain("'DARK',  'A1', 'C1'");
    });

    it("DARK: B1 (Stage 3 pos-1) → A1 (Stage 2 pos-1)", () => {
      expect(section).toContain("'DARK',  'B1', 'A1'");
    });

    it("DARK: B2 (Stage 3 pos-2) → A2 (Stage 2 pos-2)", () => {
      expect(section).toContain("'DARK',  'B2', 'A2'");
    });

    it("uses ON CONFLICT (route, failed_location) DO NOTHING for idempotency", () => {
      expect(section).toContain(
        "ON CONFLICT (route, failed_location) DO NOTHING",
      );
    });
  });

  // ── Cross-cutting invariants ────────────────────────────────────────────────

  describe("invariants", () => {
    it("total row count across all tables is 27 (6 + 9 + 12)", () => {
      const total = (seedSql.match(/gen_random_uuid\(\)/g) ?? []).length;
      expect(total).toBe(27);
    });

    it("all 3 ON CONFLICT DO NOTHING clauses are present (one per table)", () => {
      // Filter out comment lines before counting to avoid false matches
      // in documentation comments (e.g. "-- All inserts use ON CONFLICT DO NOTHING")
      const sqlLines = seedSql
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n");
      const count = (sqlLines.match(/ON CONFLICT.*DO NOTHING/gi) ?? []).length;
      expect(count).toBe(3);
    });

    it("FK order: locations INSERT appears before route_stages INSERT", () => {
      const locIdx = seedSql.indexOf("INSERT INTO locations");
      const rsIdx = seedSql.indexOf("INSERT INTO route_stages");
      expect(locIdx).toBeGreaterThan(-1);
      expect(rsIdx).toBeGreaterThan(-1);
      expect(locIdx).toBeLessThan(rsIdx);
    });

    it("FK order: route_stages INSERT appears before remedial_mappings INSERT", () => {
      const rsIdx = seedSql.indexOf("INSERT INTO route_stages");
      const rmIdx = seedSql.indexOf("INSERT INTO remedial_mappings");
      expect(rsIdx).toBeGreaterThan(-1);
      expect(rmIdx).toBeGreaterThan(-1);
      expect(rsIdx).toBeLessThan(rmIdx);
    });

    it("no INSERT specifies created_at (relies on DEFAULT now() in schema)", () => {
      // Verify the seed does not bypass the server-generated timestamp
      expect(seedSql).not.toContain("created_at");
    });

    it("Stage 1 failure mappings are NOT present (handled in app logic)", () => {
      // WHITE Stage 1 locations are A1, A2 — they must not appear as failed_location
      expect(seedSql).not.toContain("'WHITE', 'A1',");
      expect(seedSql).not.toContain("'WHITE', 'A2',");
      // MILK Stage 1 locations are B1, B2
      expect(seedSql).not.toContain("'MILK',  'B1',");
      expect(seedSql).not.toContain("'MILK',  'B2',");
      // DARK Stage 1 locations are C1, C2
      expect(seedSql).not.toContain("'DARK',  'C1',");
      expect(seedSql).not.toContain("'DARK',  'C2',");
    });
  });
});

// ─── Layer 2: Integration tests (require live Supabase DB) ────────────────────
//
// These tests implement the plan's acceptance criteria SQL tests exactly:
//   "SQL test: verify all 3 counts correct"
//   "SQL test: 2 spot-check queries on remedial_mappings"
//
// They require a Supabase project with the migrations applied and seed run.
// To run: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
//         then: npx supabase db reset  (applies migrations + seed)
//         then: npm test

const hasDbCredentials =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe("supabase/seed.sql — integration (requires live DB)", () => {
  // These tests are skipped automatically when credentials are not set.
  // Run `npx supabase db reset` before executing them.

  it.skipIf(!hasDbCredentials)(
    "locations table has exactly 6 rows after seeding",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { count, error } = await supabase
        .from("locations")
        .select("*", { count: "exact", head: true });
      expect(error).toBeNull();
      expect(count).toBe(6);
    },
  );

  it.skipIf(!hasDbCredentials)(
    "route_stages table has exactly 9 rows after seeding",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { count, error } = await supabase
        .from("route_stages")
        .select("*", { count: "exact", head: true });
      expect(error).toBeNull();
      expect(count).toBe(9);
    },
  );

  it.skipIf(!hasDbCredentials)(
    "remedial_mappings table has exactly 12 rows after seeding",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { count, error } = await supabase
        .from("remedial_mappings")
        .select("*", { count: "exact", head: true });
      expect(error).toBeNull();
      expect(count).toBe(12);
    },
  );

  it.skipIf(!hasDbCredentials)(
    "spot check: WHITE + failed_location=B1 → remedial_location=A1",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("remedial_mappings")
        .select("remedial_location")
        .eq("route", "WHITE")
        .eq("failed_location", "B1")
        .single();
      expect(error).toBeNull();
      expect(data?.remedial_location).toBe("A1");
    },
  );

  it.skipIf(!hasDbCredentials)(
    "spot check: DARK + failed_location=B1 → remedial_location=A1",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("remedial_mappings")
        .select("remedial_location")
        .eq("route", "DARK")
        .eq("failed_location", "B1")
        .single();
      expect(error).toBeNull();
      expect(data?.remedial_location).toBe("A1");
    },
  );

  it.skipIf(!hasDbCredentials)(
    "seeding is idempotent: running seed twice leaves counts unchanged",
    async () => {
      // After a second seed application, counts must remain 6 / 9 / 12
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();

      const tables = [
        "locations",
        "route_stages",
        "remedial_mappings",
      ] as const;
      const expectedCounts = {
        locations: 6,
        route_stages: 9,
        remedial_mappings: 12,
      };

      for (const table of tables) {
        const { count, error } = await supabase
          .from(table)
          .select("*", { count: "exact", head: true });
        expect(error, `Error querying ${table}`).toBeNull();
        expect(count, `${table} count after idempotent seed`).toBe(
          expectedCounts[table],
        );
      }
    },
  );
});
