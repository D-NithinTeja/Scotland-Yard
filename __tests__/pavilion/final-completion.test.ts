/**
 * TASK-033 — Tests for Final Completion API.
 *
 * Requirements satisfied:
 *   - FR-034: Stage 3 verified completion unlocks final finish recording
 *   - FR-036 / FR-053: Monotonic forward-only state progression & DB integrity
 *   - FR-058 / RULE-010: Official server-generated timestamps
 *   - RULE-009: Team must complete Stage 3 before final finish
 *   - RULE-020: Server timestamp is immutable
 *   - RULE-021: Atomic and idempotent recording
 *
 * Acceptance criteria covered:
 *   ✓ Stage 3 not complete → 400 STAGE_3_INCOMPLETE
 *   ✓ Stage 3 complete → teams.finished_at set; audit entry created
 *   ✓ Second call → same finished_at returned (is_new=false)
 *   ✓ finished_at is server-generated
 *   ✓ 401 unauthenticated, 403 unauthorized role
 *   ✓ 400 missing team_id
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { recordFinalCompletion } from "@/lib/pavilion/recordFinalCompletion";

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
  const url = new URL("http://localhost:3000/api/pavilion/final-completion");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/pavilion/final-completion — Auth & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/pavilion/final-completion/route");
    const req = createJsonPostRequest({ team_id: "W001" });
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

    const { POST } = await import("@/app/api/pavilion/final-completion/route");
    const req = createJsonPostRequest({ team_id: "W001" });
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

    const { POST } = await import("@/app/api/pavilion/final-completion/route");
    const req = createJsonPostRequest({});
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("team_id is required");
  });
});

describe("lib/pavilion/recordFinalCompletion.ts — RPC execution path", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("successfully records final completion via RPC with server timestamp and is_new: true", async () => {
    // Acceptance criterion: Stage 3 complete → teams.finished_at set; audit entry created
    const fixedUtc = "2026-09-23T08:30:00.000Z";
    mockRpc.mockResolvedValueOnce({
      data: {
        team_id: "W001",
        finished_at_utc: fixedUtc,
        is_new: true,
      },
      error: null,
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.team_id).toBe("W001");
    expect(res.data?.finished_at_utc).toBe(fixedUtc);
    expect(res.data?.finished_at_ist).toBe("23/09/2026, 14:00:00");
    expect(res.data?.is_new).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("record_final_completion", {
      p_team_id: "W001",
      p_operator_id: "op-pav-1",
    });
  });

  it("returns existing finish timestamp on second call with is_new: false (idempotent)", async () => {
    // Acceptance criterion: Second call → same finished_at returned (is_new=false)
    const fixedUtc = "2026-09-23T08:30:00.000Z";
    mockRpc.mockResolvedValueOnce({
      data: {
        team_id: "W001",
        finished_at_utc: fixedUtc,
        is_new: false,
      },
      error: null,
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.finished_at_utc).toBe(fixedUtc);
    expect(res.data?.is_new).toBe(false);
  });

  it("returns 400 STAGE_3_INCOMPLETE when RPC throws P0008", async () => {
    // Acceptance criterion: Stage 3 not complete → 400
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0008", message: "Stage 3 is not complete" },
    });

    const fakeSupabase = { rpc: mockRpc };
    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("STAGE_3_INCOMPLETE");
    expect(res.error).toContain("Stage 3 is not complete");
  });
});

describe("lib/pavilion/recordFinalCompletion.ts — Fallback / Direct DB operations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records final completion when Stage 3 transition exists", async () => {
    const mockUpdateTeam = vi.fn().mockReturnValue({
      eq: () => ({
        is: () => ({
          select: () => ({
            single: () =>
              Promise.resolve({
                data: { finished_at: "2026-09-23T08:45:00.000Z" },
                error: null,
              }),
          }),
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
                  maybeSingle: () =>
                    Promise.resolve({
                      data: { id: "trans-stage-3" },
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

    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.is_new).toBe(true);
    expect(res.data?.finished_at_utc).toBe("2026-09-23T08:45:00.000Z");
    expect(mockUpdateTeam).toHaveBeenCalled();
    expect(mockInsertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "FINAL_COMPLETION",
        team_id: "W001",
      })
    );
  });

  it("blocks with 400 STAGE_3_INCOMPLETE when Stage 3 transition does not exist", async () => {
    const mockUpdateTeam = vi.fn();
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
                  maybeSingle: () =>
                    Promise.resolve({
                      data: null, // No stage 3 transition!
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

    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(400);
    expect(res.code).toBe("STAGE_3_INCOMPLETE");
    expect(mockUpdateTeam).not.toHaveBeenCalled();
    expect(mockInsertAudit).not.toHaveBeenCalled();
  });

  it("records final completion when Stage 3 locations are complete in location_completions without prior transition", async () => {
    const mockUpdateTeam = vi.fn().mockReturnValue({
      eq: () => ({
        is: () => ({
          select: () => ({
            single: () =>
              Promise.resolve({
                data: { finished_at: "2026-09-23T09:00:00.000Z" },
                error: null,
              }),
          }),
        }),
      }),
    });

    const mockInsertTransition = vi.fn().mockResolvedValue({ error: null });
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
                      current_stage: 3,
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
                      data: [
                        { location_code: "C1", completion_type: "NORMAL" },
                        { location_code: "C2", completion_type: "NORMAL" },
                      ],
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

    const res = await recordFinalCompletion(fakeSupabase, {
      teamId: "W001",
      operatorId: "op-pav-1",
    });

    expect(res.status).toBe(200);
    expect(res.data?.is_new).toBe(true);
    expect(mockInsertTransition).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: "W001",
        stage_number: 3,
        operator_id: "op-pav-1",
      })
    );
    expect(mockUpdateTeam).toHaveBeenCalled();
    expect(mockInsertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "FINAL_COMPLETION",
        team_id: "W001",
      })
    );
  });
});
