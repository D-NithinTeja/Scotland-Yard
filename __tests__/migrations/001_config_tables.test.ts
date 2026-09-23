import { readFileSync } from "fs";
import { join } from "path";
import crypto from "crypto";
import { newDb, IMemoryDb } from "pg-mem";
import { describe, it, expect, beforeEach } from "vitest";

describe("Migration 001_config_tables.sql", () => {
  let db: IMemoryDb;

  beforeEach(() => {
    db = newDb();
    db.public.registerFunction({
      name: "gen_random_uuid",
      impure: true,
      implementation: () => crypto.randomUUID(),
    });

    const migrationPath = join(
      process.cwd(),
      "supabase",
      "migrations",
      "001_config_tables.sql"
    );
    const sql = readFileSync(migrationPath, "utf-8");
    db.public.none(sql);
  });

  describe("Migration execution", () => {
    it("applies the migration without error", () => {
      // If beforeEach didn't throw, migration applied cleanly
      const tables = db.public.many(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
      );
      const names = tables.map((t) => t.table_name);
      expect(names).toContain("locations");
      expect(names).toContain("route_stages");
      expect(names).toContain("remedial_mappings");
    });
  });

  describe("locations table", () => {
    it("allows inserting valid locations", () => {
      db.public.none(
        "INSERT INTO locations (code, name) VALUES ('A1', 'STEP')"
      );
      const row = db.public.one("SELECT * FROM locations WHERE code = 'A1'");
      expect(row.code).toBe("A1");
      expect(row.name).toBe("STEP");
      expect(row.active).toBe(true);
      expect(row.id).toBeDefined();
    });

    it("rejects duplicate location codes (UNIQUE constraint)", () => {
      db.public.none(
        "INSERT INTO locations (code, name) VALUES ('A1', 'STEP')"
      );
      expect(() => {
        db.public.none(
          "INSERT INTO locations (code, name) VALUES ('A1', 'Duplicate STEP')"
        );
      }).toThrow();
    });

    it("rejects NULL code or name", () => {
      expect(() => {
        db.public.none("INSERT INTO locations (code, name) VALUES (NULL, 'STEP')");
      }).toThrow();
      expect(() => {
        db.public.none("INSERT INTO locations (code, name) VALUES ('A1', NULL)");
      }).toThrow();
    });
  });

  describe("route_stages table", () => {
    beforeEach(() => {
      // Seed required locations for foreign keys
      db.public.none(`
        INSERT INTO locations (code, name) VALUES 
          ('A1', 'STEP'),
          ('A2', 'SAC'),
          ('B1', 'LHC-D'),
          ('B2', 'New Sports Complex');
      `);
    });

    it("allows inserting valid route stages", () => {
      db.public.none(`
        INSERT INTO route_stages (route, stage_number, location_1, location_2)
        VALUES ('WHITE', 1, 'A1', 'A2')
      `);
      const row = db.public.one(
        "SELECT * FROM route_stages WHERE route = 'WHITE' AND stage_number = 1"
      );
      expect(row.route).toBe("WHITE");
      expect(row.stage_number).toBe(1);
      expect(row.location_1).toBe("A1");
      expect(row.location_2).toBe("A2");
      expect(row.id).toBeDefined();
    });

    it("enforces CHECK constraint on route (only WHITE, MILK, DARK allowed)", () => {
      // Required test in TASK-002: invalid route value -> CHECK error
      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('INVALID_ROUTE', 1, 'A1', 'A2')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('white', 1, 'A1', 'A2')
        `);
      }).toThrow();

      // Valid routes should succeed
      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 1, 'A1', 'A2')
        `);
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('MILK', 1, 'B1', 'B2')
        `);
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('DARK', 1, 'A1', 'B1')
        `);
      }).not.toThrow();
    });

    it("enforces CHECK constraint on stage_number (between 1 and 3)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 0, 'A1', 'A2')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 4, 'A1', 'A2')
        `);
      }).toThrow();
    });

    it("enforces UNIQUE constraint on (route, stage_number)", () => {
      // Required test in TASK-002: duplicate route+stage_number -> constraint error
      db.public.none(`
        INSERT INTO route_stages (route, stage_number, location_1, location_2)
        VALUES ('WHITE', 1, 'A1', 'A2')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 1, 'B1', 'B2')
        `);
      }).toThrow();
    });

    it("enforces foreign key constraints to locations(code)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 1, 'NONEXISTENT', 'A2')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 1, 'A1', 'NONEXISTENT')
        `);
      }).toThrow();
    });

    it("enforces distinct locations for a stage", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO route_stages (route, stage_number, location_1, location_2)
          VALUES ('WHITE', 1, 'A1', 'A1')
        `);
      }).toThrow();
    });
  });

  describe("remedial_mappings table", () => {
    beforeEach(() => {
      db.public.none(`
        INSERT INTO locations (code, name) VALUES 
          ('A1', 'STEP'),
          ('A2', 'SAC'),
          ('B1', 'LHC-D'),
          ('B2', 'New Sports Complex');
      `);
    });

    it("allows inserting valid remedial mappings", () => {
      db.public.none(`
        INSERT INTO remedial_mappings (route, failed_location, remedial_location)
        VALUES ('WHITE', 'B1', 'A1')
      `);
      const row = db.public.one(
        "SELECT * FROM remedial_mappings WHERE route = 'WHITE' AND failed_location = 'B1'"
      );
      expect(row.route).toBe("WHITE");
      expect(row.failed_location).toBe("B1");
      expect(row.remedial_location).toBe("A1");
      expect(row.id).toBeDefined();
    });

    it("enforces CHECK constraint on route", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO remedial_mappings (route, failed_location, remedial_location)
          VALUES ('INVALID', 'B1', 'A1')
        `);
      }).toThrow();
    });

    it("enforces UNIQUE constraint on (route, failed_location)", () => {
      db.public.none(`
        INSERT INTO remedial_mappings (route, failed_location, remedial_location)
        VALUES ('WHITE', 'B1', 'A1')
      `);

      expect(() => {
        db.public.none(`
          INSERT INTO remedial_mappings (route, failed_location, remedial_location)
          VALUES ('WHITE', 'B1', 'A2')
        `);
      }).toThrow();
    });

    it("enforces foreign key constraints to locations(code)", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO remedial_mappings (route, failed_location, remedial_location)
          VALUES ('WHITE', 'NONEXISTENT', 'A1')
        `);
      }).toThrow();

      expect(() => {
        db.public.none(`
          INSERT INTO remedial_mappings (route, failed_location, remedial_location)
          VALUES ('WHITE', 'B1', 'NONEXISTENT')
        `);
      }).toThrow();
    });

    it("enforces distinct failed and remedial locations", () => {
      expect(() => {
        db.public.none(`
          INSERT INTO remedial_mappings (route, failed_location, remedial_location)
          VALUES ('WHITE', 'B1', 'B1')
        `);
      }).toThrow();
    });
  });
});
