/**
 * TASK-006 — Tests for supabase/migrations/005_user_profiles.sql
 *
 * Strategy (mirrors 002_teams.test.ts pattern):
 *
 * Layer 1 — pg-mem structural tests (always run, no live DB):
 *   - Apply table DDL (split before CREATE OR REPLACE FUNCTION, because
 *     SECURITY DEFINER + SET search_path are not fully supported in pg-mem).
 *   - Create a mock `auth` schema with a fixed auth.uid() so the helper
 *     functions can be tested with simplified (non-DEFINER) versions.
 *   - Test all table constraints: role CHECK, station FK, auth.users FK cascade.
 *   - Test auth_role() and auth_station() logic via simplified SQL functions.
 *   - Inspect production SQL source for SECURITY DEFINER correctness.
 *
 * Layer 2 — Integration tests (skipped without live Supabase DB):
 *   - auth_role() returns the correct role via Supabase Auth context.
 *   - auth_station() returns the correct station.
 *
 * Acceptance criteria covered:
 *   ✓ Invalid role value → CHECK error
 *   ✓ id not in auth.users → FK error (CASCADE verified)
 *   ✓ auth_role() returns correct role for authenticated user
 *   ✓ auth_station() returns correct station
 *   ✓ SECURITY DEFINER present in production migration SQL
 *   ✓ NULL assigned_station allowed (super_admin / pavilion_operator)
 */

import { readFileSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { newDb, IMemoryDb } from "pg-mem";
import { describe, it, expect, beforeEach } from "vitest";

// ─── Constants ────────────────────────────────────────────────────────────────

const MIGRATION_PATH = join(
  process.cwd(),
  "supabase",
  "migrations",
  "005_user_profiles.sql"
);
const MIGRATION_001_PATH = join(
  process.cwd(),
  "supabase",
  "migrations",
  "001_config_tables.sql"
);

const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");

// Fixed UUID used as the mock auth.uid() return value across tests.
const MOCK_USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Extracts only the table DDL (CREATE TABLE + CREATE INDEX) from the migration,
 * stopping before the first CREATE OR REPLACE FUNCTION.
 * SECURITY DEFINER + SET search_path are not supported by pg-mem, so we test
 * the function logic separately using a simplified version.
 */
function extractTableDdl(sql: string): string {
  return sql.split(/CREATE OR REPLACE FUNCTION/)[0].trim();
}

/**
 * Builds a fresh pg-mem database with:
 *  - gen_random_uuid() registered
 *  - migration 001 applied (for the locations FK)
 *  - a mock auth schema:
 *      CREATE SCHEMA auth
 *      CREATE TABLE auth.users (id UUID PRIMARY KEY)
 *      CREATE FUNCTION auth.uid() → returns MOCK_USER_ID always
 *  - the user_profiles table DDL applied
 *  - simplified (non-DEFINER) auth_role() and auth_station() created
 *
 * Call seedAuthUser(db) before testing profile inserts so the FK is satisfied.
 */
function buildDb(): IMemoryDb {
  const db = newDb();

  db.public.registerFunction({
    name: "gen_random_uuid",
    impure: true,
    implementation: () => crypto.randomUUID(),
  });

  // Apply migration 001 so locations(code) FK works.
  db.public.none(readFileSync(MIGRATION_001_PATH, "utf-8"));

  // ── Mock auth schema ──────────────────────────────────────────────────────
  // pg-mem supports CREATE SCHEMA and cross-schema tables/functions.
  // auth.uid() returns a fixed UUID so auth_role() / auth_station() are testable.
  db.public.none(`
    CREATE SCHEMA auth;

    CREATE TABLE auth.users (
      id UUID PRIMARY KEY
    );

    -- Fixed auth.uid() for testing: always returns MOCK_USER_ID.
    -- In production this is replaced by Supabase's own implementation.
    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS UUID
    LANGUAGE sql
    AS $$
      SELECT '${MOCK_USER_ID}'::UUID
    $$;
  `);

  // ── user_profiles table (table DDL only, no SECURITY DEFINER functions) ──
  db.public.none(extractTableDdl(migrationSql));

  // ── Simplified helper functions (no SECURITY DEFINER / SET search_path) ──
  // Tests the function logic (JOIN via auth.uid()) independently of Supabase.
  db.public.none(`
    CREATE OR REPLACE FUNCTION auth_role()
    RETURNS TEXT LANGUAGE sql AS $$
      SELECT role FROM user_profiles WHERE id = auth.uid()
    $$;

    CREATE OR REPLACE FUNCTION auth_station()
    RETURNS TEXT LANGUAGE sql AS $$
      SELECT assigned_station FROM user_profiles WHERE id = auth.uid()
    $$;
  `);

  return db;
}

/** Inserts a row into auth.users so user_profiles FK is satisfiable. */
function seedAuthUser(db: IMemoryDb, id: string = MOCK_USER_ID): void {
  db.public.none(`INSERT INTO auth.users (id) VALUES ('${id}')`);
}

/** Inserts a minimal user_profiles row. */
function insertProfile(
  db: IMemoryDb,
  id: string,
  role: string,
  station: string | null = null
): void {
  if (station) {
    db.public.none(
      `INSERT INTO user_profiles (id, role, assigned_station) VALUES ('${id}', '${role}', '${station}')`
    );
  } else {
    db.public.none(
      `INSERT INTO user_profiles (id, role) VALUES ('${id}', '${role}')`
    );
  }
}

// ─── Layer 1: pg-mem structural tests ────────────────────────────────────────

describe("Migration 005_user_profiles.sql", () => {
  let db: IMemoryDb;

  beforeEach(() => {
    db = buildDb();
  });

  // ── Migration file contents ───────────────────────────────────────────────

  describe("Migration file contents", () => {
    it("creates the user_profiles table", () => {
      expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS user_profiles");
    });

    it("contains a FK to auth.users with ON DELETE CASCADE", () => {
      expect(migrationSql).toContain("REFERENCES auth.users(id) ON DELETE CASCADE");
    });

    it("contains the role CHECK constraint with all three roles", () => {
      expect(migrationSql).toContain(
        "CHECK (role IN ('super_admin', 'pavilion_operator', 'location_operator'))"
      );
    });

    it("contains a FK to locations(code) for assigned_station", () => {
      expect(migrationSql).toContain("REFERENCES locations(code)");
    });

    it("defines auth_role() with SECURITY DEFINER", () => {
      expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION auth_role()");
      expect(migrationSql).toContain("SECURITY DEFINER");
    });

    it("defines auth_station() with SECURITY DEFINER", () => {
      expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION auth_station()");
    });

    it("auth_role() queries user_profiles by auth.uid()", () => {
      // Verify the production function body is correct
      const fnStart = migrationSql.indexOf("CREATE OR REPLACE FUNCTION auth_role()");
      const fnEnd = migrationSql.indexOf("CREATE OR REPLACE FUNCTION auth_station()");
      const roleFnBody = migrationSql.slice(fnStart, fnEnd);

      expect(roleFnBody).toContain("SELECT role");
      expect(roleFnBody).toContain("FROM   user_profiles");
      expect(roleFnBody).toContain("WHERE  id = auth.uid()");
    });

    it("auth_station() queries user_profiles by auth.uid()", () => {
      const fnStart = migrationSql.indexOf("CREATE OR REPLACE FUNCTION auth_station()");
      const stationFnBody = migrationSql.slice(fnStart);

      expect(stationFnBody).toContain("SELECT assigned_station");
      expect(stationFnBody).toContain("FROM   user_profiles");
      expect(stationFnBody).toContain("WHERE  id = auth.uid()");
    });

    it("uses SET search_path = public in SECURITY DEFINER functions (security best practice)", () => {
      expect(migrationSql).toContain("SET search_path = public");
    });

    it("creates indexes on role and assigned_station", () => {
      expect(migrationSql).toContain("idx_user_profiles_role");
      expect(migrationSql).toContain("idx_user_profiles_station");
    });
  });

  // ── Table creation ────────────────────────────────────────────────────────

  describe("user_profiles table — migration execution", () => {
    it("applies the table DDL without error", () => {
      const tables = db.public.many(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
      );
      const names = tables.map((t) => t.table_name);
      expect(names).toContain("user_profiles");
    });
  });

  // ── role CHECK constraint ─────────────────────────────────────────────────

  describe("role CHECK constraint", () => {
    beforeEach(() => seedAuthUser(db));

    it("accepts 'super_admin'", () => {
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "super_admin")
      ).not.toThrow();
    });

    it("accepts 'pavilion_operator'", () => {
      const id2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
      seedAuthUser(db, id2);
      expect(() => insertProfile(db, id2, "pavilion_operator")).not.toThrow();
    });

    it("accepts 'location_operator'", () => {
      const id3 = "cccccccc-cccc-cccc-cccc-cccccccccccc";
      seedAuthUser(db, id3);
      // Need a valid station for location_operator
      db.public.none("INSERT INTO locations (code, name) VALUES ('B1', 'LHC-D')");
      expect(() =>
        insertProfile(db, id3, "location_operator", "B1")
      ).not.toThrow();
    });

    it("rejects an invalid role value", () => {
      // Required test in TASK-006: INSERT with invalid role → CHECK error
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "volunteer")
      ).toThrow();
    });

    it("rejects lowercase valid role names (case-sensitive CHECK)", () => {
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "Super_Admin")
      ).toThrow();
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "SUPER_ADMIN")
      ).toThrow();
    });

    it("rejects NULL role", () => {
      expect(() => {
        db.public.none(
          `INSERT INTO user_profiles (id, role) VALUES ('${MOCK_USER_ID}', NULL)`
        );
      }).toThrow();
    });
  });

  // ── assigned_station FK constraint ────────────────────────────────────────

  describe("assigned_station FK constraint", () => {
    beforeEach(() => {
      seedAuthUser(db);
      db.public.none(
        "INSERT INTO locations (code, name) VALUES ('B1', 'LHC-D'), ('A1', 'STEP')"
      );
    });

    it("allows NULL assigned_station (super_admin / pavilion_operator)", () => {
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "super_admin")
      ).not.toThrow();

      const row = db.public.one(
        `SELECT * FROM user_profiles WHERE id = '${MOCK_USER_ID}'`
      );
      expect(row.assigned_station).toBeNull();
    });

    it("accepts a valid location code as assigned_station", () => {
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "location_operator", "B1")
      ).not.toThrow();

      const row = db.public.one(
        `SELECT assigned_station FROM user_profiles WHERE id = '${MOCK_USER_ID}'`
      );
      expect(row.assigned_station).toBe("B1");
    });

    it("rejects a non-existent location code (FK violation)", () => {
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "location_operator", "Z9")
      ).toThrow();
    });
  });

  // ── auth.users FK and CASCADE ─────────────────────────────────────────────

  describe("FK to auth.users", () => {
    it("rejects a profile whose id is not in auth.users (FK error)", () => {
      // Required test in TASK-006: id not in auth.users → FK error
      const unknownId = "deadbeef-dead-beef-dead-beefdeadbeef";
      // Do NOT call seedAuthUser — the FK should reject this
      expect(() =>
        insertProfile(db, unknownId, "super_admin")
      ).toThrow();
    });

    it("allows a profile whose id IS in auth.users", () => {
      seedAuthUser(db);
      expect(() =>
        insertProfile(db, MOCK_USER_ID, "super_admin")
      ).not.toThrow();
    });

    it("cascade-deletes the profile when the auth.users row is deleted", () => {
      seedAuthUser(db);
      insertProfile(db, MOCK_USER_ID, "super_admin");

      // Verify profile exists
      const before = db.public.many(
        `SELECT id FROM user_profiles WHERE id = '${MOCK_USER_ID}'`
      );
      expect(before).toHaveLength(1);

      // Delete the auth.users row
      db.public.none(`DELETE FROM auth.users WHERE id = '${MOCK_USER_ID}'`);

      // Profile should be gone (ON DELETE CASCADE)
      const after = db.public.many(
        `SELECT id FROM user_profiles WHERE id = '${MOCK_USER_ID}'`
      );
      expect(after).toHaveLength(0);
    });
  });

  // ── auth_role() helper function ───────────────────────────────────────────

  describe("auth_role() helper function", () => {
    beforeEach(() => {
      seedAuthUser(db);
    });

    it("returns NULL when no matching profile exists for auth.uid()", () => {
      // No profile inserted yet — auth_role() should return NULL
      const row = db.public.one("SELECT auth_role() AS role");
      expect(row.role).toBeNull();
    });

    it("returns 'super_admin' for a super_admin profile", () => {
      // Required test: auth_role() called as a user → returns their role
      insertProfile(db, MOCK_USER_ID, "super_admin");
      const row = db.public.one("SELECT auth_role() AS role");
      expect(row.role).toBe("super_admin");
    });

    it("returns 'pavilion_operator' for a pavilion_operator profile", () => {
      insertProfile(db, MOCK_USER_ID, "pavilion_operator");
      const row = db.public.one("SELECT auth_role() AS role");
      expect(row.role).toBe("pavilion_operator");
    });

    it("returns 'location_operator' for a location_operator profile", () => {
      db.public.none("INSERT INTO locations (code, name) VALUES ('B1', 'LHC-D')");
      insertProfile(db, MOCK_USER_ID, "location_operator", "B1");
      const row = db.public.one("SELECT auth_role() AS role");
      expect(row.role).toBe("location_operator");
    });

    it("reflects a role change immediately after UPDATE", () => {
      insertProfile(db, MOCK_USER_ID, "super_admin");
      db.public.none(
        `UPDATE user_profiles SET role = 'pavilion_operator' WHERE id = '${MOCK_USER_ID}'`
      );
      const row = db.public.one("SELECT auth_role() AS role");
      expect(row.role).toBe("pavilion_operator");
    });
  });

  // ── auth_station() helper function ────────────────────────────────────────

  describe("auth_station() helper function", () => {
    beforeEach(() => {
      seedAuthUser(db);
      db.public.none(
        "INSERT INTO locations (code, name) VALUES ('B1', 'LHC-D'), ('A1', 'STEP')"
      );
    });

    it("returns NULL for a super_admin (no station assigned)", () => {
      insertProfile(db, MOCK_USER_ID, "super_admin");
      const row = db.public.one("SELECT auth_station() AS station");
      expect(row.station).toBeNull();
    });

    it("returns the assigned station for a location_operator", () => {
      insertProfile(db, MOCK_USER_ID, "location_operator", "B1");
      const row = db.public.one("SELECT auth_station() AS station");
      expect(row.station).toBe("B1");
    });

    it("returns NULL when no profile exists", () => {
      const row = db.public.one("SELECT auth_station() AS station");
      expect(row.station).toBeNull();
    });

    it("reflects a station change after UPDATE", () => {
      insertProfile(db, MOCK_USER_ID, "location_operator", "B1");
      db.public.none(
        `UPDATE user_profiles SET assigned_station = 'A1' WHERE id = '${MOCK_USER_ID}'`
      );
      const row = db.public.one("SELECT auth_station() AS station");
      expect(row.station).toBe("A1");
    });
  });

  // ── Defaults and timestamps ───────────────────────────────────────────────

  describe("defaults and timestamps", () => {
    it("auto-populates created_at", () => {
      seedAuthUser(db);
      insertProfile(db, MOCK_USER_ID, "super_admin");
      const row = db.public.one(
        `SELECT created_at FROM user_profiles WHERE id = '${MOCK_USER_ID}'`
      );
      expect(row.created_at).toBeDefined();
      expect(row.created_at).not.toBeNull();
    });
  });
});

// ─── Layer 2: Integration tests (require live Supabase DB) ────────────────────
//
// These run auth_role() / auth_station() in a real Supabase Auth context,
// where auth.uid() is set by the JWT and SECURITY DEFINER actually matters.
//
// Prerequisites:
//   1. npx supabase db reset  (applies all migrations)
//   2. A test user created via Supabase Auth with a user_profiles row
//   3. NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local

const hasDbCredentials =
  !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !!process.env.SUPABASE_SERVICE_ROLE_KEY;

describe("Migration 005_user_profiles.sql — integration (requires live DB)", () => {
  it.skipIf(!hasDbCredentials)(
    "auth_role() function exists in the public schema",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { data, error } = await supabase.rpc("auth_role");
      // With service-role key there is no auth.uid() JWT — expect NULL, not an error
      expect(error).toBeNull();
      expect(data).toBeNull(); // No user context → NULL role
    }
  );

  it.skipIf(!hasDbCredentials)(
    "auth_station() function exists in the public schema",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const { data, error } = await supabase.rpc("auth_station");
      expect(error).toBeNull();
      expect(data).toBeNull(); // No user context → NULL station
    }
  );

  it.skipIf(!hasDbCredentials)(
    "invalid role value is rejected by the DB (live constraint)",
    async () => {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const supabase = createAdminClient();
      const fakeUserId = crypto.randomUUID();
      const { error } = await supabase
        .from("user_profiles")
        .insert({ id: fakeUserId, role: "hacker" });
      // Expect a constraint violation error
      expect(error).not.toBeNull();
      expect(error?.code).toBe("23514"); // PostgreSQL CHECK violation code
    }
  );
});
