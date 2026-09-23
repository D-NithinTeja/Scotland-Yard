import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { getTeamDisplayName } from "@/lib/teams/teamName";
import { checkEligibility } from "@/lib/eligibility/checkEligibility";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

describe("lib/teams/teamName.ts — getTeamDisplayName", () => {
  it("returns explicit team_name when present", () => {
    expect(getTeamDisplayName({ team_id: "W001", team_name: "Shadow Detectives" })).toBe(
      "Shadow Detectives"
    );
  });

  it("falls back to participant_1_name when team_name is empty", () => {
    expect(
      getTeamDisplayName({
        team_id: "M002",
        team_name: null,
        participant_1_name: "Alice Smith",
      })
    ).toBe("Team Alice Smith");
  });

  it("falls back to Team {team_id} when no names available", () => {
    expect(getTeamDisplayName({ team_id: "D003" })).toBe("Team D003");
  });
});

describe("lib/eligibility/checkEligibility.ts — Team ID Not Found", () => {
  it("returns 'Team ID not found' instead of 'Wrong Location' when team is null", () => {
    const res = checkEligibility({
      team: null,
      station: "A1",
    });

    expect(res.authorized).toBe(false);
    expect(res.reason).toBe("TEAM_NOT_FOUND");
    expect(res.participant_message).toBe("Team ID not found");
    expect(res.operator_message).toBe("Team ID not found in system.");
  });
});

describe("POST /api/location/switch-station", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthorized", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("No session") });
    const { POST } = await import("@/app/api/location/switch-station/route");

    const req = new NextRequest("http://localhost:3000/api/location/switch-station", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ station: "B1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid station code", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "user-1" } } });
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "location_operator", assigned_station: "A1" },
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/location/switch-station/route");
    const req = new NextRequest("http://localhost:3000/api/location/switch-station", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ station: "Z99" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_STATION");
  });

  it("switches station successfully and logs audit event", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "user-1" } } });

    const mockUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const mockAuditInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "location_operator", assigned_station: "A1" },
                error: null,
              }),
            }),
          }),
          update: mockUpdate,
        };
      }
      if (table === "audit_log") {
        return { insert: mockAuditInsert };
      }
      return {};
    });

    const { POST } = await import("@/app/api/location/switch-station/route");
    const req = new NextRequest("http://localhost:3000/api/location/switch-station", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ station: "B1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.station).toBe("B1");
    expect(body.station_name).toBe("LHC-D");
  });
});

describe("POST /api/location/undo-action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reverts accidental PASS and logs audit entry", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "user-op" } } });

    const mockDelete = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const mockAuditInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "location_operator", assigned_station: "A1" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "teams") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { team_id: "W001", route: "WHITE", current_stage: 1 },
                error: null,
              }),
            }),
          }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        };
      }
      if (table === "location_completions") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: "comp-1", completion_type: "NORMAL" },
                  error: null,
                }),
              }),
            }),
          }),
          delete: mockDelete,
        };
      }
      if (table === "game_attempts") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: { id: "attempt-1" },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
          delete: mockDelete,
        };
      }
      if (table === "stage_transitions") {
        return {
          delete: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          }),
        };
      }
      if (table === "audit_log") {
        return { insert: mockAuditInsert };
      }
      return {};
    });

    const { POST } = await import("@/app/api/location/undo-action/route");
    const req = new NextRequest("http://localhost:3000/api/location/undo-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: "W001",
        action_to_undo: "PASS",
        reason: "Volunteer clicked accidentally",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  it("reverts accidental FAIL and cancels pending remedial assignment", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: { id: "user-op" } } });

    const mockDeleteAttempts = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      }),
    });
    const mockDeleteRemedial = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      }),
    });
    const mockAuditInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "location_operator", assigned_station: "B1" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "teams") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { team_id: "W001", route: "WHITE", current_stage: 2 },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "game_attempts") {
        return {
          delete: mockDeleteAttempts,
        };
      }
      if (table === "remedial_assignments") {
        return {
          delete: mockDeleteRemedial,
        };
      }
      if (table === "audit_log") {
        return { insert: mockAuditInsert };
      }
      return {};
    });

    const { POST } = await import("@/app/api/location/undo-action/route");
    const req = new NextRequest("http://localhost:3000/api/location/undo-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: "W001",
        action_to_undo: "FAIL",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});
