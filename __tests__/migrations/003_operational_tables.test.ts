import { readFileSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { newDb, IMemoryDb, DataType } from "pg-mem";
import { describe, it, expect, beforeEach } from "vitest";

describe("Migration 003_operational_tables.sql", () => {
  let db: IMemoryDb;

  const OPERATOR_1 = "00000000-0000-0000-0000-000000000001";
  const OPERATOR_2 = "00000000-0000-0000-0000-000000000002";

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

    const root = process.cwd();

    // 1. Run Migration 001
    const mig001 = readFileSync(
      join(root, "supabase/migrations/001_config_tables.sql"),
      "utf-8"
    );
    db.public.none(mig001);

    // 2. Run Migration 002 (DDL part)
    const mig002 = readFileSync(
      join(root, "supabase/migrations/002_teams.sql"),
      "utf-8"
    );
    const tableDdl002 = mig002.split(/CREATE OR REPLACE FUNCTION/)[0].trim();
    db.public.none(tableDdl002);

    // 3. Run Migration 003
    const mig003 = readFileSync(
      join(root, "supabase/migrations/003_operational_tables.sql"),
      "utf-8"
    );
    db.public.none(mig003);

    // Seed test data
    db.public.none(`
      INSERT INTO locations (code, name) VALUES 
        ('A1', 'STEP'),
        ('A2', 'SAC'),
        ('B1', 'LHC-D'),
        ('B2', 'New Sports Complex');

      INSERT INTO teams (
        team_id, route,
        participant_1_name, participant_2_name, participant_3_name
      ) VALUES 
        ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie'),
        ('W002', 'WHITE', 'Dave', 'Eve', 'Frank');
    `);
  });

  describe("game_attempts table", () => {
    it("allows inserting valid game attempts", () => {
      db.public.none(`
        INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
        VALUES ('W001', 'A1', 1, 'FAIL', '${OPERATOR_1}')
      `);
      db.public.none(`
        INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
        VALUES ('W001', 'A1', 2, 'PASS', '${OPERATOR_1}')
      `);

      const rows = db.public.many(
        "SELECT * FROM game_attempts WHERE team_id = 'W001' ORDER BY attempt_number ASC"
      );
      expect(rows).toHaveLength(2);
      expect(rows[0].attempt_number).toBe(1);
      expect(rows[0].result).toBe("FAIL");
      expect(rows[1].attempt_number).toBe(2);
      expect(rows[1].result).toBe("PASS");
      expect(rows[0].created_at).toBeDefined();
    });

    it("enforces CHECK constraint on attempt_number (attempt_number=4 fails)", () => {
      // Required test in TASK-004: attempt_number=4 -> CHECK error
      expect(() => {
        db.public.none(`
          INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
          VALUES ('W001', 'A1', 4, 'PASS', '${OPERATOR_1}')
        `);
      }).toThrow();

      // attempt_number=0 should also fail
      expect(() => {
        db.public.none(`
          INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
          VALUES ('W001', 'A1', 0, 'PASS', '${OPERATOR_1}')
        `);
      }).toThrow();
    });

    it("enforces CHECK constraint on result (only PASS or FAIL allowed)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
          VALUES ('W001', 'A1', 1, 'DRAW', '${OPERATOR_1}')
        `);
      }).toThrow();
    });

    it("enforces foreign key constraints to teams and locations", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
          VALUES ('W999', 'A1', 1, 'PASS', '${OPERATOR_1}')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO game_attempts (team_id, location_code, attempt_number, result, operator_id)
          VALUES ('W001', 'Z9', 1, 'PASS', '${OPERATOR_1}')
        `);
      }).toThrow();
    });
  });

  describe("location_completions table and idempotency", () => {
    it("enforces partial unique index: duplicate NORMAL completion fails", () => {
      // Required test in TASK-004: duplicate NORMAL completion -> error
      db.public.none(`
        INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
        VALUES ('W001', 'A1', 'NORMAL', '${OPERATOR_1}')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'NORMAL', '${OPERATOR_2}')
        `);
      }).toThrow();
    });

    it("allows duplicate REMEDIAL completions for the same team and location", () => {
      // Required test in TASK-004: duplicate REMEDIAL completion -> succeeds
      expect(() => {
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'REMEDIAL', '${OPERATOR_1}')
        `);
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'REMEDIAL', '${OPERATOR_2}')
        `);
      }).not.toThrow();

      const rows = db.public.many(
        "SELECT * FROM location_completions WHERE team_id = 'W001' AND location_code = 'A1' AND completion_type = 'REMEDIAL'"
      );
      expect(rows).toHaveLength(2);
    });

    it("allows a NORMAL and a REMEDIAL completion for the same team and location", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'NORMAL', '${OPERATOR_1}');
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'REMEDIAL', '${OPERATOR_1}');
        `);
      }).not.toThrow();
    });

    it("allows different teams to have NORMAL completions at the same location", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'NORMAL', '${OPERATOR_1}');
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W002', 'A1', 'NORMAL', '${OPERATOR_1}');
        `);
      }).not.toThrow();
    });

    it("enforces CHECK constraint on completion_type", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO location_completions (team_id, location_code, completion_type, operator_id)
          VALUES ('W001', 'A1', 'BONUS', '${OPERATOR_1}')
        `);
      }).toThrow();
    });
  });

  describe("remedial_assignments table", () => {
    it("allows creating and updating remedial assignments", () => {
      db.public.none(`
        INSERT INTO remedial_assignments (
          team_id, failed_location, remedial_location, assigned_by
        ) VALUES (
          'W001', 'B1', 'A1', '${OPERATOR_1}'
        )
      `);

      const row = db.public.one(
        "SELECT * FROM remedial_assignments WHERE team_id = 'W001'"
      );
      expect(row.status).toBe("PENDING");
      expect(row.failed_location).toBe("B1");
      expect(row.remedial_location).toBe("A1");
      expect(row.completed_at).toBeNull();
      expect(row.completed_by).toBeNull();

      // Complete the remedial assignment
      db.public.none(`
        UPDATE remedial_assignments
        SET status = 'COMPLETED',
            completed_at = now(),
            completed_by = '${OPERATOR_2}'
        WHERE team_id = 'W001'
      `);

      const updated = db.public.one(
        "SELECT * FROM remedial_assignments WHERE team_id = 'W001'"
      );
      expect(updated.status).toBe("COMPLETED");
      expect(updated.completed_by).toBe(OPERATOR_2);
      expect(updated.completed_at).toBeDefined();
    });

    it("enforces CHECK constraint on remedial_assignments status", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO remedial_assignments (
            team_id, failed_location, remedial_location, status, assigned_by
          ) VALUES (
            'W001', 'B1', 'A1', 'INVALID_STATUS', '${OPERATOR_1}'
          )
        `);
      }).toThrow();

      // All 4 valid statuses should succeed
      const validStatuses = [
        "PENDING",
        "COMPLETED",
        "FAILED_BACK_TO_QUEUE",
        "CANCELLED",
      ];
      for (const status of validStatuses) {
        expect(() => {
          db.public.none(`
            INSERT INTO remedial_assignments (
              team_id, failed_location, remedial_location, status, assigned_by
            ) VALUES (
              'W001', 'B1', 'A1', '${status}', '${OPERATOR_1}'
            )
          `);
        }).not.toThrow();
      }
    });

    it("enforces distinct failed and remedial locations", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO remedial_assignments (
            team_id, failed_location, remedial_location, assigned_by
          ) VALUES (
            'W001', 'B1', 'B1', '${OPERATOR_1}'
          )
        `);
      }).toThrow();
    });
  });

  describe("stage_transitions table and idempotency", () => {
    it("allows recording a valid stage transition", () => {
      db.public.none(`
        INSERT INTO stage_transitions (team_id, stage_number, operator_id)
        VALUES ('W001', 2, '${OPERATOR_1}')
      `);

      const row = db.public.one(
        "SELECT * FROM stage_transitions WHERE team_id = 'W001' AND stage_number = 2"
      );
      expect(row.team_id).toBe("W001");
      expect(row.stage_number).toBe(2);
      expect(row.operator_id).toBe(OPERATOR_1);
      expect(row.transitioned_at).toBeDefined();
    });

    it("enforces UNIQUE constraint: duplicate stage transition fails", () => {
      // Required test in TASK-004: duplicate stage_transition -> error
      db.public.none(`
        INSERT INTO stage_transitions (team_id, stage_number, operator_id)
        VALUES ('W001', 2, '${OPERATOR_1}')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 2, '${OPERATOR_2}')
        `);
      }).toThrow();
    });

    it("allows stage transitions for different stages of the same team", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 2, '${OPERATOR_1}');
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 3, '${OPERATOR_2}');
        `);
      }).not.toThrow();
    });

    it("allows the same stage transition for different teams", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 2, '${OPERATOR_1}');
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W002', 2, '${OPERATOR_1}');
        `);
      }).not.toThrow();
    });

    it("enforces CHECK constraint on stage_number (1 to 3)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 0, '${OPERATOR_1}')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO stage_transitions (team_id, stage_number, operator_id)
          VALUES ('W001', 4, '${OPERATOR_1}')
        `);
      }).toThrow();
    });
  });
});
