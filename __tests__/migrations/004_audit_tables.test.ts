import { readFileSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { newDb, IMemoryDb, DataType } from "pg-mem";
import { describe, it, expect, beforeEach } from "vitest";

describe("Migration 004_audit_tables.sql", () => {
  let db: IMemoryDb;

  const ACTOR_1 = "00000000-0000-0000-0000-000000000001";
  const ACTOR_2 = "00000000-0000-0000-0000-000000000002";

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

    // 3. Run Migration 004
    const mig004 = readFileSync(
      join(root, "supabase/migrations/004_audit_tables.sql"),
      "utf-8"
    );
    db.public.none(mig004);

    // Seed test locations and teams
    db.public.none(`
      INSERT INTO locations (code, name) VALUES 
        ('A1', 'STEP'),
        ('B1', 'LHC-D');

      INSERT INTO teams (
        team_id, route,
        participant_1_name, participant_2_name, participant_3_name
      ) VALUES 
        ('W001', 'WHITE', 'Alice', 'Bob', 'Charlie');
    `);
  });

  describe("card_replacements table", () => {
    it("allows inserting valid card replacements", () => {
      db.public.none(`
        INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
        VALUES ('W001', 'Card fell into water fountain', 1, '${ACTOR_1}')
      `);

      const row = db.public.one(
        "SELECT * FROM card_replacements WHERE team_id = 'W001'"
      );
      expect(row.team_id).toBe("W001");
      expect(row.reason).toBe("Card fell into water fountain");
      expect(row.replacement_number).toBe(1);
      expect(row.issued_by).toBe(ACTOR_1);
      expect(row.issued_at).toBeDefined();
    });

    it("enforces reason NOT NULL constraint", () => {
      // Required test in TASK-005: card_replacements reason NOT NULL enforced
      expect(() => {
        db.public.none(`
          INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
          VALUES ('W001', NULL, 1, '${ACTOR_1}')
        `);
      }).toThrow();
    });

    it("enforces UNIQUE constraint on (team_id, replacement_number)", () => {
      db.public.none(`
        INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
        VALUES ('W001', 'Lost original card', 1, '${ACTOR_1}')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
          VALUES ('W001', 'Lost card again', 1, '${ACTOR_2}')
        `);
      }).toThrow();

      // Different replacement_number for same team succeeds
      expect(() => {
        db.public.none(`
          INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
          VALUES ('W001', 'Lost card again', 2, '${ACTOR_2}')
        `);
      }).not.toThrow();
    });

    it("enforces CHECK constraint on replacement_number (>= 1)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
          VALUES ('W001', 'Invalid number', 0, '${ACTOR_1}')
        `);
      }).toThrow();
    });

    it("enforces foreign key to teams table", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO card_replacements (team_id, reason, replacement_number, issued_by)
          VALUES ('W999', 'Non-existent team', 1, '${ACTOR_1}')
        `);
      }).toThrow();
    });
  });

  describe("audit_log table", () => {
    it("allows inserting an audit log entry (row created)", () => {
      // Required test in TASK-005: INSERT to audit_log -> row created
      db.public.none(`
        INSERT INTO audit_log (
          actor_id, action, team_id, location_code,
          old_state, new_state, metadata
        ) VALUES (
          '${ACTOR_1}', 'RECORD_COMPLETION', 'W001', 'A1',
          '{"status": "IN_PROGRESS"}'::jsonb,
          '{"status": "COMPLETED"}'::jsonb,
          '{"operator_name": "John"}'::jsonb
        )
      `);

      const row = db.public.one("SELECT * FROM audit_log WHERE team_id = 'W001'");
      expect(row.actor_id).toBe(ACTOR_1);
      expect(row.action).toBe("RECORD_COMPLETION");
      expect(row.team_id).toBe("W001");
      expect(row.location_code).toBe("A1");
      expect(row.old_state).toEqual({ status: "IN_PROGRESS" });
      expect(row.new_state).toEqual({ status: "COMPLETED" });
      expect(row.metadata).toEqual({ operator_name: "John" });
      expect(row.created_at).toBeDefined();
    });

    it("allows system-level audit entries without team_id or location_code", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO audit_log (actor_id, action, metadata)
          VALUES ('${ACTOR_1}', 'EVENT_START', '{"note": "Round 1 started"}'::jsonb)
        `);
      }).not.toThrow();

      const row = db.public.one(
        "SELECT * FROM audit_log WHERE action = 'EVENT_START'"
      );
      expect(row.team_id).toBeNull();
      expect(row.location_code).toBeNull();
    });

    it("enforces foreign key constraints to teams and locations when provided", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO audit_log (actor_id, action, team_id)
          VALUES ('${ACTOR_1}', 'TEST_ACTION', 'W999')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO audit_log (actor_id, action, location_code)
          VALUES ('${ACTOR_1}', 'TEST_ACTION', 'Z9')
        `);
      }).toThrow();
    });
  });

  describe("anomaly_flags table", () => {
    it("allows creating an anomaly flag with resolved default false", () => {
      db.public.none(`
        INSERT INTO anomaly_flags (team_id, anomaly_type, description)
        VALUES ('W001', 'TIME_GAP_EXCEEDED', 'Stage 2 completed in under 2 minutes')
      `);

      const row = db.public.one(
        "SELECT * FROM anomaly_flags WHERE team_id = 'W001'"
      );
      expect(row.team_id).toBe("W001");
      expect(row.anomaly_type).toBe("TIME_GAP_EXCEEDED");
      expect(row.description).toBe("Stage 2 completed in under 2 minutes");
      expect(row.resolved).toBe(false);
      expect(row.resolved_by).toBeNull();
      expect(row.resolved_at).toBeNull();
      expect(row.detected_at).toBeDefined();
    });

    it("allows resolving an anomaly flag", () => {
      db.public.none(`
        INSERT INTO anomaly_flags (team_id, anomaly_type, description)
        VALUES ('W001', 'CARD_DISCREPANCY', 'Sticker present but DB incomplete')
      `);

      db.public.none(`
        UPDATE anomaly_flags
        SET resolved = true,
            resolved_by = '${ACTOR_2}',
            resolved_at = now()
        WHERE team_id = 'W001'
      `);

      const updated = db.public.one(
        "SELECT * FROM anomaly_flags WHERE team_id = 'W001'"
      );
      expect(updated.resolved).toBe(true);
      expect(updated.resolved_by).toBe(ACTOR_2);
      expect(updated.resolved_at).toBeDefined();
    });

    it("enforces foreign key to teams table", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO anomaly_flags (team_id, anomaly_type, description)
          VALUES ('W999', 'TEST', 'Non-existent team')
        `);
      }).toThrow();
    });
  });
});
