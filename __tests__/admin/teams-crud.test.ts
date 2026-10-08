/**
 * TASK-015 — Tests for Team CRUD API & validateTeam helper.
 *
 * Requirements satisfied:
 *   - FR-011: Admin can create and update teams
 *   - FR-012 / FR-013: All 3 participant names required
 *   - FR-014: Roll numbers optional
 *   - RULE-001: Team ID pattern ^[WMD][0-9]{3}$
 *   - RULE-002: Route derivation from team_id prefix (W→WHITE, M→MILK, D→DARK)
 *
 * Acceptance criteria covered:
 *   ✓ POST valid data → team created with correct route derived from prefix
 *   ✓ POST duplicate team_id → 409
 *   ✓ POST team_id='X001' → 400 with validation error
 *   ✓ PUT updates participant name but ignores attempts to change team_id or route
 *   ✓ Non-admin → 403
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { validateTeam, deriveRouteFromTeamId } from "@/lib/teams/validateTeam";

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

function createJsonRequest(urlStr: string, method: string, body?: any): NextRequest {
  const url = new URL(urlStr);
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("lib/teams/validateTeam.ts (Unit)", () => {
  it("derives routes correctly from team ID prefixes (W→WHITE, M→MILK, D→DARK)", () => {
    // Acceptance criterion: Route derivation from prefix
    expect(deriveRouteFromTeamId("W001")).toBe("WHITE");
    expect(deriveRouteFromTeamId("M042")).toBe("MILK");
    expect(deriveRouteFromTeamId("D100")).toBe("DARK");
    expect(deriveRouteFromTeamId("X001")).toBeNull();
  });

  it("rejects invalid team_id patterns (e.g. 'X001', 'W01', 'W1234')", () => {
    // Acceptance criterion: POST team_id='X001' → 400 with validation error
    const resX = validateTeam({
      team_id: "X001",
      participant_1_name: "Alice",
      participant_2_name: "Bob",
      participant_3_name: "Charlie",
    });
    expect(resX.valid).toBe(false);
    expect(resX.errors.some((e) => e.includes("Invalid team_id format"))).toBe(true);

    const resShort = validateTeam({
      team_id: "W01",
      participant_1_name: "Alice",
      participant_2_name: "Bob",
      participant_3_name: "Charlie",
    });
    expect(resShort.valid).toBe(false);

    const resLong = validateTeam({
      team_id: "W1234",
      participant_1_name: "Alice",
      participant_2_name: "Bob",
      participant_3_name: "Charlie",
    });
    expect(resLong.valid).toBe(false);
  });

  it("requires all 3 participant names to be present and non-empty", () => {
    const resMissingP3 = validateTeam({
      team_id: "W001",
      participant_1_name: "Alice",
      participant_2_name: "Bob",
      participant_3_name: "", // missing!
    });
    expect(resMissingP3.valid).toBe(false);
    expect(resMissingP3.errors).toContain("participant_3_name is required");
  });

  it("accepts valid team with optional roll numbers and initializes current_stage to 1", () => {
    const res = validateTeam({
      team_id: "M007",
      participant_1_name: "James",
      participant_1_roll: "CS007",
      participant_2_name: "Moneypenny",
      participant_3_name: "Q",
    });
    expect(res.valid).toBe(true);
    expect(res.team?.team_id).toBe("M007");
    expect(res.team?.route).toBe("MILK");
    expect(res.team?.current_stage).toBe(1);
    expect(res.team?.participant_1_roll).toBe("CS007");
    expect(res.team?.participant_2_roll).toBeNull();
  });
});

describe("POST /api/admin/teams (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when caller is not super_admin", async () => {
    // Acceptance criterion: Non-admin → 403
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-op-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "location_operator" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams", "POST", {
      team_id: "W001",
      participant_1_name: "A",
      participant_2_name: "B",
      participant_3_name: "C",
    });
    const res = await POST(req);

    expect(res.status).toBe(403);
  });

  it("returns 400 when validation fails (invalid team_id)", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-admin-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "super_admin" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams", "POST", {
      team_id: "X001", // Invalid prefix!
      participant_1_name: "A",
      participant_2_name: "B",
      participant_3_name: "C",
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("VALIDATION_ERROR");
  });

  it("returns 409 when team_id already exists", async () => {
    // Acceptance criterion: POST duplicate team_id → 409
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "super_admin" },
              error: null,
            }),
        }),
      }),
    });

    // Duplicate check query -> found existing team!
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { team_id: "W001" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/teams/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams", "POST", {
      team_id: "W001",
      participant_1_name: "A",
      participant_2_name: "B",
      participant_3_name: "C",
    });
    const res = await POST(req);

    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("DUPLICATE_TEAM_ID");
  });

  it("creates team with correct route derived from prefix and status 201", async () => {
    // Acceptance criterion: POST valid data → team created with correct route
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "super_admin" },
              error: null,
            }),
        }),
      }),
    });

    // Duplicate check query -> none
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    });

    // Insert query
    const mockInsert = vi.fn().mockReturnValue({
      select: () => ({
        single: () =>
          Promise.resolve({
            data: {
              team_id: "W001",
              route: "WHITE",
              current_stage: 1,
              participant_1_name: "Alice",
              participant_2_name: "Bob",
              participant_3_name: "Charlie",
            },
            error: null,
          }),
      }),
    });
    mockFrom.mockReturnValueOnce({
      insert: mockInsert,
    });

    const { POST } = await import("@/app/api/admin/teams/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams", "POST", {
      team_id: "W001",
      participant_1_name: "Alice",
      participant_2_name: "Bob",
      participant_3_name: "Charlie",
    });
    const res = await POST(req);

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.team.team_id).toBe("W001");
    expect(json.team.route).toBe("WHITE");
    expect(json.team.current_stage).toBe(1);
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: "W001",
        route: "WHITE",
        current_stage: 1,
      })
    );
  });
});

describe("PUT /api/admin/teams/[team_id] (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates participant name but ignores attempts to change team_id or route", async () => {
    // Acceptance criterion: PUT updates participant name but ignores attempts to change team_id
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "super_admin" },
              error: null,
            }),
        }),
      }),
    });

    // Existing team check
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { team_id: "W001" },
              error: null,
            }),
        }),
      }),
    });

    // Update query
    const mockUpdate = vi.fn().mockReturnValue({
      eq: () => ({
        select: () => ({
          single: () =>
            Promise.resolve({
              data: {
                team_id: "W001",
                route: "WHITE",
                participant_1_name: "Alice Updated",
              },
              error: null,
            }),
        }),
      }),
    });
    mockFrom.mockReturnValueOnce({
      update: mockUpdate,
    });

    const { PUT } = await import("@/app/api/admin/teams/[team_id]/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/W001", "PUT", {
      team_id: "D999", // Should be ignored!
      route: "DARK", // Should be ignored!
      participant_1_name: "Alice Updated",
    });
    const res = await PUT(req, {
      params: Promise.resolve({ team_id: "W001" }),
    });

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.not.objectContaining({
        team_id: "D999",
        route: "DARK",
      })
    );
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        participant_1_name: "Alice Updated",
      })
    );
  });

  it("updates team_name, captain_phone, and captain_email via PUT /api/admin/teams/[team_id]", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-uid" } },
    });
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    // Check team existence
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { team_id: "W001" },
            error: null,
          }),
        }),
      }),
    });

    // Update query
    const mockUpdate = vi.fn().mockReturnValue({
      eq: () => ({
        select: () => ({
          single: () =>
            Promise.resolve({
              data: {
                team_id: "W001",
                team_name: "Sherlock Gang",
                captain_phone: "+91 99999 88888",
                captain_email: "sherlock@event.nitk.edu",
              },
              error: null,
            }),
        }),
      }),
    });
    mockFrom.mockReturnValueOnce({
      update: mockUpdate,
    });

    const { PUT } = await import("@/app/api/admin/teams/[team_id]/route");
    const req = createJsonRequest("http://localhost:3000/api/admin/teams/W001", "PUT", {
      team_name: "Sherlock Gang",
      captain_phone: "+91 99999 88888",
      captain_email: "sherlock@event.nitk.edu",
    });
    const res = await PUT(req, {
      params: Promise.resolve({ team_id: "W001" }),
    });

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        team_name: "Sherlock Gang",
        captain_phone: "+91 99999 88888",
        captain_email: "sherlock@event.nitk.edu",
      })
    );
  });
});
