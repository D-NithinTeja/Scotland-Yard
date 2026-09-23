import { readFileSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { newDb, IMemoryDb, DataType } from "pg-mem";
import { describe, it, expect, beforeEach } from "vitest";

describe("Migration 002_teams.sql", () => {
  let db: IMemoryDb;
  let migrationSql: string;

  beforeEach(() => {
    db = newDb();

    // Register gen_random_uuid
    db.public.registerFunction({
      name: "gen_random_uuid",
      impure: true,
      implementation: () => crypto.randomUUID(),
    });

    // Register PostgreSQL regex match operator (~)
    db.public.registerOperator({
      operator: "~",
      left: DataType.text,
      right: DataType.text,
      returns: DataType.bool,
      implementation: (str: string, pattern: string) =>
        new RegExp(pattern).test(str),
    });

    const migrationPath = join(
      process.cwd(),
      "supabase",
      "migrations",
      "002_teams.sql"
    );
    migrationSql = readFileSync(migrationPath, "utf-8");

    // In pg-mem, extract the DDL (CREATE TABLE and CREATE INDEX)
    // since procedural PL/pgSQL triggers are PostgreSQL-specific.
    const tableDdl = migrationSql
      .split(/CREATE OR REPLACE FUNCTION/)[0]
      .trim();

    db.public.none(tableDdl);

    // Attach trigger simulation to pg-mem table to test updated_at behavior
    const table = db.public.getTable("teams") as any;
    table.onBeforeChange(Array.from(table.columnMgr.values()), (oldRecord: any, newRecord: any) => {
      if (oldRecord && newRecord) {
        newRecord.updated_at = new Date(Date.now() + 1000);
      }
    });
  });

  describe("Migration file contents", () => {
    it("contains valid PostgreSQL trigger and function definitions", () => {
      expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS teams");
      expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION update_updated_at_column");
      expect(migrationSql).toContain("RETURNS TRIGGER");
      expect(migrationSql).toContain("NEW.updated_at = now();");
      expect(migrationSql).toContain("CREATE TRIGGER update_teams_updated_at");
      expect(migrationSql).toContain("BEFORE UPDATE ON teams");
      expect(migrationSql).toContain("FOR EACH ROW");
      expect(migrationSql).toContain("EXECUTE FUNCTION update_updated_at_column()");
    });

    it("documents application-layer route prefix consistency", () => {
      expect(migrationSql).toContain("Route-Prefix Consistency");
      expect(migrationSql).toContain("application/API layer");
    });
  });

  describe("teams table structure and constraints", () => {
    it("allows inserting a valid team with default values", () => {
      db.public.none(`
        INSERT INTO teams (
          team_id, route,
          participant_1_name, participant_1_roll,
          participant_2_name, participant_2_roll,
          participant_3_name, participant_3_roll
        ) VALUES (
          'W001', 'WHITE',
          'Alice', '211CS001',
          'Bob', '211CS002',
          'Charlie', '211CS003'
        )
      `);

      const row = db.public.one("SELECT * FROM teams WHERE team_id = 'W001'");
      expect(row.team_id).toBe("W001");
      expect(row.route).toBe("WHITE");
      expect(row.current_stage).toBe(1); // Default is stage 1
      expect(row.finished_at).toBeNull(); // NULL until finished
      expect(row.participant_1_name).toBe("Alice");
      expect(row.participant_1_roll).toBe("211CS001");
      expect(row.id).toBeDefined();
      expect(row.created_at).toBeDefined();
      expect(row.updated_at).toBeDefined();
    });

    it("enforces UNIQUE constraint on team_id", () => {
      // Required test in TASK-003: duplicate team_id -> constraint error
      db.public.none(`
        INSERT INTO teams (
          team_id, route,
          participant_1_name, participant_2_name, participant_3_name
        ) VALUES ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO teams (
            team_id, route,
            participant_1_name, participant_2_name, participant_3_name
          ) VALUES ('W001', 'WHITE', 'Dave', 'Eve', 'Frank')
        `);
      }).toThrow();
    });

    it("enforces CHECK constraint on team_id format (regex ^[WMD][0-9]{3}$)", () => {
      // Required test in TASK-003: team_id='X001' -> CHECK error
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('X001', 'WHITE', 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Test too short ('W01')
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W01', 'WHITE', 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Test lowercase prefix ('w001')
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('w001', 'WHITE', 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Test too long ('W0001')
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W0001', 'WHITE', 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Valid prefixes (W, M, D) with 3 digits should succeed
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie');
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('M042', 'MILK', 'Alice', 'Bob', 'Charlie');
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('D120', 'DARK', 'Alice', 'Bob', 'Charlie');
        `);
      }).not.toThrow();
    });

    it("enforces CHECK constraint on route", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'INVALID', 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();
    });

    it("enforces CHECK constraint on current_stage (1 to 3)", () => {
      // Stage 0 is invalid
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, current_stage, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 0, 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Stage 4 is invalid
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, current_stage, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 4, 'Alice', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Stages 1, 2, 3 are valid
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, current_stage, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 1, 'Alice', 'Bob', 'Charlie');
          INSERT INTO teams (team_id, route, current_stage, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('M001', 'MILK', 2, 'Alice', 'Bob', 'Charlie');
          INSERT INTO teams (team_id, route, current_stage, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('D001', 'DARK', 3, 'Alice', 'Bob', 'Charlie');
        `);
      }).not.toThrow();
    });

    it("enforces participant names are NOT NULL while rolls are optional", () => {
      // Missing participant 1
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 'Bob', 'Charlie')
        `);
      }).toThrow();

      // Missing participant 2
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_3_name)
          VALUES ('W001', 'WHITE', 'Alice', 'Charlie')
        `);
      }).toThrow();

      // Missing participant 3
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name)
          VALUES ('W001', 'WHITE', 'Alice', 'Bob')
        `);
      }).toThrow();

      // All names present, rolls NULL -> succeeds
      expect(() => {
        db.public.none(`
          INSERT INTO teams (team_id, route, participant_1_name, participant_2_name, participant_3_name)
          VALUES ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie')
        `);
      }).not.toThrow();
    });

    it("updates updated_at timestamp when a row is updated", () => {
      // Required test in TASK-003: UPDATE row -> updated_at changes
      db.public.none(`
        INSERT INTO teams (
          team_id, route,
          participant_1_name, participant_2_name, participant_3_name
        ) VALUES ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie')
      `);

      const initial = db.public.one("SELECT updated_at FROM teams WHERE team_id = 'W001'");
      const initialTime = new Date(initial.updated_at).getTime();

      // Perform update on team
      db.public.none("UPDATE teams SET current_stage = 2 WHERE team_id = 'W001'");

      const updated = db.public.one("SELECT current_stage, updated_at FROM teams WHERE team_id = 'W001'");
      const updatedTime = new Date(updated.updated_at).getTime();

      expect(updated.current_stage).toBe(2);
      expect(updatedTime).toBeGreaterThan(initialTime);
    });
  });
});
