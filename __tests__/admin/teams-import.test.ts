/**
 * TASK-016 — Tests for CSV Import API & parseTeamsCsv parser.
 *
 * Requirements satisfied:
 *   - FR-010: Bulk team import via CSV
 *   - FR-011: Super admin auth enforcement
 *   - FR-012 / FR-013: All 3 participant names required
 *   - FR-014: Optional roll numbers
 *   - RULE-001: Team ID pattern ^[WMD][0-9]{3}$
 *   - RULE-002: Route derivation from team_id prefix (W→WHITE, M→MILK, D→DARK)
 *   - All-or-nothing: if any row is invalid or duplicate, 0 rows are imported.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { parseTeamsCsv } from "@/lib/teams/parseTeamsCsv";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock admin client
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

function createJsonRequest(urlStr: string, body: any): NextRequest {
  const url = new URL(urlStr);
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("lib/teams/parseTeamsCsv.ts (Unit)", () => {
  it("parses valid CSV with CRLF and BOM correctly", () => {
    const csv =
      "\uFEFFteam_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\r\n" +
      "W001,Alice,R01,Bob,R02,Charlie,R03\r\n" +
      "M002,Diana,,Edward,R05,Fiona,\r\n" +
      "D003,George,R07,Hannah,R08,Ian,R09\r\n";

    const result = parseTeamsCsv(csv);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.teams).toHaveLength(3);

    expect(result.teams[0]).toMatchObject({
      row: 2,
      team_id: "W001",
      route: "WHITE",
      current_stage: 1,
      participant_1_name: "Alice",
      participant_1_roll: "R01",
    });

    expect(result.teams[1]).toMatchObject({
      row: 3,
      team_id: "M002",
      route: "MILK",
      participant_1_roll: null,
      participant_3_roll: null,
    });

    expect(result.teams[2]).toMatchObject({
      row: 4,
      team_id: "D003",
      route: "DARK",
    });
  });

  it("handles quotes with commas inside fields", () => {
    const csv =
      'team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n' +
      'W010,"Smith, John",R01,"Doe, Jane",R02,"Taylor, Alex",R03\n';

    const result = parseTeamsCsv(csv);
    expect(result.valid).toBe(true);
    expect(result.teams[0].participant_1_name).toBe("Smith, John");
    expect(result.teams[0].participant_2_name).toBe("Doe, Jane");
    expect(result.teams[0].participant_3_name).toBe("Taylor, Alex");
  });

  it("rejects CSV with missing required headers", () => {
    const csv = "team_id,participant_1_name,participant_2_name\nW001,Alice,Bob\n";
    const result = parseTeamsCsv(csv);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field === "header" && e.message.includes("participant_3_name"))).toBe(true);
  });

  it("flags row-level errors for invalid team_id and missing names", () => {
    const csv =
      "team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "INVALID,Alice,,Bob,,Charlie,\n" +
      "W002,Alice,,,Bob,,\n"; // missing participant_3

    const result = parseTeamsCsv(csv);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.row === 2 && e.field === "team_id")).toBe(true);
    expect(result.errors.some((e) => e.row === 3 && e.field === "participant_3_name")).toBe(true);
  });

  it("detects duplicate team_id within the CSV file", () => {
    const csv =
      "team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "W001,Alice,,Bob,,Charlie,\n" +
      "W001,Dave,,Eve,,Frank,\n";

    const result = parseTeamsCsv(csv);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.row === 3 && e.message.includes("Duplicate team_id"))).toBe(true);
  });
});

describe("POST /api/admin/teams/import (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when user is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "operator-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { role: "location_operator" }, error: null }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", {
      csv: "team_id,participant_1_name,participant_2_name,participant_3_name\nW001,A,B,C\n",
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 400 when CSV content is empty", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { role: "super_admin" }, error: null }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", { csv: "" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("EMPTY_CSV");
  });

  it("aborts and returns 400 with row errors when any row fails validation", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { role: "super_admin" }, error: null }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const badCsv =
      "team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "W001,Alice,,Bob,,Charlie,\n" +
      "X999,David,,Eve,,Frank,\n"; // Invalid team_id prefix!

    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", { csv: badCsv });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("CSV_VALIDATION_ERROR");
    expect(json.errors.some((e: any) => e.row === 3 && e.field === "team_id")).toBe(true);
    // Ensure insert was NEVER called
    expect(mockFrom).not.toHaveBeenCalledWith("teams");
  });

  it("aborts and returns 400 when team_ids already exist in database", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { role: "super_admin" }, error: null }),
        }),
      }),
    });

    // DB duplicate check query -> returns existing team W001
    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () => Promise.resolve({ data: [{ team_id: "W001" }], error: null }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const csv =
      "team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "W001,Alice,,Bob,,Charlie,\n" +
      "M002,David,,Eve,,Frank,\n";

    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", { csv });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("DUPLICATE_TEAMS_EXIST");
    expect(json.errors).toHaveLength(1);
    expect(json.errors[0].row).toBe(2);
    expect(json.errors[0].message).toContain("already exists in database");
  });

  it("successfully imports valid teams in bulk (all-or-nothing)", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { role: "super_admin" }, error: null }),
        }),
      }),
    });

    // Duplicate check query -> empty
    mockFrom.mockReturnValueOnce({
      select: () => ({
        in: () => Promise.resolve({ data: [], error: null }),
      }),
    });

    // Insert query
    const mockInsert = vi.fn().mockReturnValue({
      select: () =>
        Promise.resolve({
          data: [{ team_id: "W001" }, { team_id: "M002" }, { team_id: "D003" }],
          error: null,
        }),
    });
    mockFrom.mockReturnValueOnce({
      insert: mockInsert,
    });

    const csv =
      "team_id,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "W001,Alice,R1,Bob,R2,Charlie,R3\n" +
      "M002,Diana,,Edward,,Fiona,\n" +
      "D003,George,R7,Hannah,R8,Ian,R9\n";

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", { csv });
    const res = await POST(req);

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.imported).toBe(3);

    expect(mockInsert).toHaveBeenCalledWith([
      {
        team_id: "W001",
        team_name: null,
        captain_phone: null,
        captain_email: null,
        route: "WHITE",
        current_stage: 1,
        participant_1_name: "Alice",
        participant_1_roll: "R1",
        participant_2_name: "Bob",
        participant_2_roll: "R2",
        participant_3_name: "Charlie",
        participant_3_roll: "R3",
      },
      {
        team_id: "M002",
        team_name: null,
        captain_phone: null,
        captain_email: null,
        route: "MILK",
        current_stage: 1,
        participant_1_name: "Diana",
        participant_1_roll: null,
        participant_2_name: "Edward",
        participant_2_roll: null,
        participant_3_name: "Fiona",
        participant_3_roll: null,
      },
      {
        team_id: "D003",
        team_name: null,
        captain_phone: null,
        captain_email: null,
        route: "DARK",
        current_stage: 1,
        participant_1_name: "George",
        participant_1_roll: "R7",
        participant_2_name: "Hannah",
        participant_2_roll: "R8",
        participant_3_name: "Ian",
        participant_3_roll: "R9",
      },
    ]);
  });

  it("successfully parses and imports CSV with team_name, captain_phone, and captain_email", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-uid" } },
    });

    const mockSelectExisting = vi.fn().mockReturnValue({
      data: [],
      error: null,
    });
    const mockInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [{ team_id: "W001" }],
        error: null,
      }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({
                data: { role: "super_admin" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "teams") {
        return {
          select: () => ({
            in: mockSelectExisting,
          }),
          insert: mockInsert,
        };
      }
      return {};
    });

    const csv =
      "team_id,team_name,captain_phone,captain_email,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n" +
      "W001,The Sleuths,+91 98765 43210,captain@test.com,Alice,R1,Bob,R2,Charlie,R3\n";

    const { POST } = await import("@/app/api/admin/teams/import/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/import", {
      csv,
    });
    const res = await POST(req);

    expect(res.status).toBe(201);
    expect(mockInsert).toHaveBeenCalledWith([
      {
        team_id: "W001",
        team_name: "The Sleuths",
        captain_phone: "+91 98765 43210",
        captain_email: "captain@test.com",
        route: "WHITE",
        current_stage: 1,
        participant_1_name: "Alice",
        participant_1_roll: "R1",
        participant_2_name: "Bob",
        participant_2_roll: "R2",
        participant_3_name: "Charlie",
        participant_3_roll: "R3",
      },
    ]);
  });
});
