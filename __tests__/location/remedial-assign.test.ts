/**
 * TASK-025 — Tests for Remedial Assignment API.
 *
 * Requirements satisfied:
 *   - FR-023: Remedial task automatically assigned from mapping table upon 3rd failure
 *   - FR-024: Stage 2/3 failure maps to previous stage; Stage 1 has no remedial task
 *   - FR-036 / FR-053: State transition validation & database integrity
 *   - FR-049 / FR-051: Immutable audit_log entry
 *   - RULE-004: Remedial assignment required to visit remedial location
 *   - RULE-013: 3 FAIL attempts at Stage 2 or 3 trigger remedial assignment
 *   - RULE-014: Stage 1 failures do not receive remedial tasks
 *
 * Acceptance criteria covered:
 *   ✓ Stage 2/3 failure → remedial_assignments row with correct remedial_location
 *   ✓ Stage 1 → 400 "No remedial for Stage 1"
 *   ✓ Duplicate assignment request → returns existing, no second row
 *   ✓ Audit entry created
 *   ✓ 401 unauthenticated, 403 unauthorized role
 *   ✓ Guard: < 3 FAIL attempts returns 400
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { assignRemedial } from "@/lib/remedial/assignRemedial";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

function createJsonPostRequest(body: any): NextRequest {
  const url = new URL("http://localhost:3000/api/location/remedial-assign");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/location/remedial-assign — Auth & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/location/remedial-assign/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is a pavilion_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "pavilion_operator", assigned_station: null },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/location/remedial-assign/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe("FORBIDDEN");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-op-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "location_operator", assigned_station: "B1" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/location/remedial-assign/route");
    const req = createJsonPostRequest({});
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("team_id is required");
  });
});

describe("lib/remedial/assignRemedial.ts (Core Logic)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects with 400 when attempting remedial assignment for a Stage 1 location", async () => {
    // Acceptance criterion: Unit: Stage 1 detection returns 400
    // Team W001 has route WHITE. A1 is a Stage 1 location.
    const fakeSupabase = {
      from: (table: string) => {
        if (table === "teams") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      team_id: "W001",
                      route: "WHITE",
                      current_stage: 1,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        return {};
      },
    };

    const res = await assignRemedial(fakeSupabase, {
      teamId: "W001",
      station: "A1", // Stage 1 location
      operatorId: "op-uuid-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("STAGE_1_NO_REMEDIAL");
    expect(res.error).toBe("No remedial for Stage 1");
  });

  it("rejects with 400 when team has fewer than 3 FAIL attempts", async () => {
    const fakeSupabase = {
      from: (table: string) => {
        if (table === "teams") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      team_id: "W001",
                      route: "WHITE",
                      current_stage: 2,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === "remedial_assignments") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: () => Promise.resolve({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === "game_attempts") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => Promise.resolve({ count: 2, error: null }), // Only 2 fails!
                }),
              }),
            }),
          };
        }
        return {};
      },
    };

    const res = await assignRemedial(fakeSupabase, {
      teamId: "W001",
      station: "B1", // Stage 2 location
      operatorId: "op-uuid-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("INSUFFICIENT_FAIL_ATTEMPTS");
    expect(res.error).toContain("At least 3 FAIL attempts required");
  });

  it("assigns White B1 → remedial_location='A1', creates assignment and audit_log", async () => {
    // Acceptance criterion: Integration: White B1 → remedial_location='A1'
    const mockInsertAssignment = vi.fn().mockReturnValue({
      select: () => ({
        single: () =>
          Promise.resolve({
            data: { id: "rem-assign-1", assigned_at: "2026-09-23T08:00:00.000Z" },
            error: null,
          }),
      }),
    });

    const mockInsertAudit = vi.fn().mockResolvedValue({ error: null });

    const fakeSupabase = {
      from: (table: string) => {
        if (table === "teams") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      team_id: "W001",
                      route: "WHITE",
                      current_stage: 2,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === "remedial_assignments") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: () => Promise.resolve({ data: null, error: null }),
                  }),
                }),
              }),
            }),
            insert: mockInsertAssignment,
          };
        }
        if (table === "game_attempts") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => Promise.resolve({ count: 3, error: null }), // 3 FAIL attempts!
                }),
              }),
            }),
          };
        }
        if (table === "remedial_mappings") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () =>
                    Promise.resolve({
                      data: { remedial_location: "A1" },
                      error: null,
                    }),
                }),
              }),
            }),
          };
        }
        if (table === "audit_log") {
          return { insert: mockInsertAudit };
        }
        return {};
      },
    };

    const res = await assignRemedial(fakeSupabase, {
      teamId: "W001",
      station: "B1",
      operatorId: "op-uuid-1",
    });

    expect(res.status).toBe(201);
    expect(res.data?.remedial_location).toBe("A1");
    expect(res.data?.remedial_location_name).toBe("STEP");
    expect(mockInsertAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: "W001",
        failed_location: "B1",
        remedial_location: "A1",
        status: "PENDING",
      })
    );
    expect(mockInsertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "REMEDIAL_ASSIGNED",
        team_id: "W001",
        location_code: "B1",
      })
    );
  });

  it("handles duplicate assignment request by returning existing without creating a second row or audit entry", async () => {
    // Acceptance criterion: Integration: duplicate request → single row in DB
    const mockInsertAssignment = vi.fn();
    const mockInsertAudit = vi.fn();

    const fakeSupabase = {
      from: (table: string) => {
        if (table === "teams") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      team_id: "W001",
                      route: "WHITE",
                      current_stage: 2,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === "remedial_assignments") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: () =>
                      Promise.resolve({
                        data: {
                          id: "existing-rem-1",
                          remedial_location: "A1",
                          assigned_at: "2026-09-23T07:45:00.000Z",
                        },
                        error: null,
                      }),
                  }),
                }),
              }),
            }),
            insert: mockInsertAssignment,
          };
        }
        if (table === "audit_log") {
          return { insert: mockInsertAudit };
        }
        return {};
      },
    };

    const res = await assignRemedial(fakeSupabase, {
      teamId: "W001",
      station: "B1",
      operatorId: "op-uuid-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.assignment_id).toBe("existing-rem-1");
    expect(res.data?.remedial_location).toBe("A1");
    expect(mockInsertAssignment).not.toHaveBeenCalled();
    expect(mockInsertAudit).not.toHaveBeenCalled();
  });
});
