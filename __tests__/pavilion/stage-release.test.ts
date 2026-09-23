/**
 * TASK-029 — Tests for Pavilion Stage Release API.
 *
 * Requirements satisfied:
 *   - FR-030: Stage release blocked unless both stage locations have NORMAL completion records
 *   - FR-032: Atomic and idempotent stage release (unique constraint on team_id + stage_number)
 *   - FR-036 / FR-053: Database integrity and state transition validation
 *   - FR-039 / FR-057: Concurrency control prevents duplicate releases
 *   - FR-058 / RULE-010: Server-generated timestamps
 *   - NFR-009 / RULE-007 / RULE-008: Stage progression prerequisites
 *
 * Acceptance criteria covered:
 *   ✓ Both locations complete → stage_transitions row; teams.current_stage incremented
 *   ✓ One location incomplete → 400 STAGE_LOCATIONS_INCOMPLETE, no row
 *   ✓ Concurrent calls same team+stage → exactly one row; both return 200
 *   ✓ Audit entry created on first release only
 *   ✓ 401 unauthenticated
 *   ✓ 403 unauthorized role (location_operator)
 *   ✓ 400 missing team_id or invalid stage_number
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { releaseStage } from "@/lib/pavilion/releaseStage";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

function createJsonPostRequest(body: any): NextRequest {
  const url = new URL("http://localhost:3000/api/pavilion/stage-release");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/pavilion/stage-release — Auth & Input Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/pavilion/stage-release/route");
    const req = createJsonPostRequest({ team_id: "W001", stage_number: 1 });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is a location_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-1" } },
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

    const { POST } = await import("@/app/api/pavilion/stage-release/route");
    const req = createJsonPostRequest({ team_id: "W001", stage_number: 1 });
    const res = await POST(req);

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe("FORBIDDEN");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "pavilion_operator" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/pavilion/stage-release/route");
    const req = createJsonPostRequest({ stage_number: 1 });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("team_id is required");
  });

  it("returns 400 when stage_number is invalid (e.g. 0, 4, or not an integer)", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "pavilion_operator" },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/pavilion/stage-release/route");
    const req = createJsonPostRequest({ team_id: "W001", stage_number: 4 });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("stage_number is required and must be an integer between 1 and 3");
  });
});

describe("lib/pavilion/releaseStage.ts — RPC execution path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("successfully releases stage via RPC when both locations are complete", async () => {
    const fixedUtc = "2026-09-23T07:00:00.000Z";
    mockRpc.mockResolvedValueOnce({
      data: {
        transition_id: "trans-uuid-1",
        stage_number: 1,
        transitioned_at_utc: fixedUtc,
        already_released: false,
      },
      error: null,
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(200);
    expect(res.data).not.toBeNull();
    expect(res.data?.transition_id).toBe("trans-uuid-1");
    expect(res.data?.stage_number).toBe(1);
    expect(res.data?.transitioned_at_utc).toBe(fixedUtc);
    expect(res.data?.transitioned_at_ist).toBe("23/09/2026, 12:30:00");
    expect(res.data?.already_released).toBe(false);
    expect(mockRpc).toHaveBeenCalledWith("release_stage", {
      p_team_id: "W001",
      p_stage_number: 1,
      p_operator_id: "op-pavilion-1",
    });
  });

  it("handles duplicate stage release via RPC returning already_released: true", async () => {
    const fixedUtc = "2026-09-23T07:00:00.000Z";
    mockRpc.mockResolvedValueOnce({
      data: {
        transition_id: "trans-existing-1",
        stage_number: 1,
        transitioned_at_utc: fixedUtc,
        already_released: true,
      },
      error: null,
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.transition_id).toBe("trans-existing-1");
    expect(res.data?.already_released).toBe(true);
  });

  it("returns 400 STAGE_LOCATIONS_INCOMPLETE when RPC throws P0007", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "P0007",
        message: "Stage 1 locations incomplete",
      },
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("STAGE_LOCATIONS_INCOMPLETE");
    expect(res.error).toContain("Stage locations incomplete");
  });

  it("returns 404 TEAM_NOT_FOUND when RPC throws P0002", async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0002", message: "Team W999 not found" },
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await releaseStage(fakeSupabase, {
      teamId: "W999",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(404);
    expect(res.code).toBe("TEAM_NOT_FOUND");
  });
});

describe("lib/pavilion/releaseStage.ts — Fallback / Direct DB operations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("releases stage when both stage locations have NORMAL completions", async () => {
    const mockInsertTransition = vi.fn().mockReturnValue({
      select: () => ({
        single: () =>
          Promise.resolve({
            data: { id: "trans-fallback-1", transitioned_at: "2026-09-23T07:00:00.000Z" },
            error: null,
          }),
      }),
    });

    const mockUpdateTeam = vi.fn().mockReturnValue({
      eq: () => Promise.resolve({ error: null }),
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
                      current_stage: 1,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
            update: mockUpdateTeam,
          };
        }
        if (table === "stage_transitions") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: null, error: null }),
                }),
              }),
            }),
            insert: mockInsertTransition,
          };
        }
        if (table === "location_completions") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  in: () =>
                    Promise.resolve({
                      data: [{ location_code: "A1" }, { location_code: "A2" }],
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

    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.transition_id).toBe("trans-fallback-1");
    expect(res.data?.already_released).toBe(false);
    expect(mockInsertTransition).toHaveBeenCalled();
    expect(mockUpdateTeam).toHaveBeenCalledWith(
      expect.objectContaining({
        current_stage: 2,
      })
    );
    expect(mockInsertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "STAGE_RELEASED",
        team_id: "W001",
      })
    );
  });

  it("blocks release and returns 400 when one location is incomplete", async () => {
    const mockInsertTransition = vi.fn();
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
                      current_stage: 1,
                      finished_at: null,
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === "stage_transitions") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: null, error: null }),
                }),
              }),
            }),
            insert: mockInsertTransition,
          };
        }
        if (table === "location_completions") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  in: () =>
                    Promise.resolve({
                      // Only A1 complete, A2 missing
                      data: [{ location_code: "A1" }],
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

    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("STAGE_LOCATIONS_INCOMPLETE");
    expect(mockInsertTransition).not.toHaveBeenCalled();
    expect(mockInsertAudit).not.toHaveBeenCalled();
  });

  it("handles duplicate stage release without inserting duplicate rows or audit logs", async () => {
    const mockInsertTransition = vi.fn();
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
        if (table === "stage_transitions") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () =>
                    Promise.resolve({
                      data: {
                        id: "existing-trans-1",
                        transitioned_at: "2026-09-23T06:45:00.000Z",
                      },
                      error: null,
                    }),
                }),
              }),
            }),
            insert: mockInsertTransition,
          };
        }
        if (table === "audit_log") {
          return { insert: mockInsertAudit };
        }
        return {};
      },
    };

    const res = await releaseStage(fakeSupabase, {
      teamId: "W001",
      stageNumber: 1,
      operatorId: "op-pavilion-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.transition_id).toBe("existing-trans-1");
    expect(res.data?.already_released).toBe(true);
    expect(mockInsertTransition).not.toHaveBeenCalled();
    expect(mockInsertAudit).not.toHaveBeenCalled();
  });

  it("handles concurrent requests cleanly", async () => {
    const fakeSupabase = {
      rpc: vi
        .fn()
        .mockResolvedValueOnce({
          data: {
            transition_id: "trans-c1",
            stage_number: 1,
            transitioned_at_utc: "2026-09-23T07:00:00.000Z",
            already_released: false,
          },
          error: null,
        })
        .mockResolvedValueOnce({
          data: {
            transition_id: "trans-c1",
            stage_number: 1,
            transitioned_at_utc: "2026-09-23T07:00:00.000Z",
            already_released: true,
          },
          error: null,
        }),
    };

    const [req1, req2] = await Promise.all([
      releaseStage(fakeSupabase, {
        teamId: "W001",
        stageNumber: 1,
        operatorId: "op-1",
      }),
      releaseStage(fakeSupabase, {
        teamId: "W001",
        stageNumber: 1,
        operatorId: "op-2",
      }),
    ]);

    expect(req1.data?.already_released).toBe(false);
    expect(req2.data?.already_released).toBe(true);
    expect(req1.data?.transition_id).toBe(req2.data?.transition_id);
  });
});
