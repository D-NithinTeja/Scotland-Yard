/**
 * TASK-035 — Tests for Super Admin Override API & applyOverride.
 *
 * Requirements satisfied:
 *   - FR-045: Super Admin state overrides
 *   - FR-046: Mandatory written reason (>= 10 chars)
 *   - FR-047: Never modifies or deletes historical records
 *   - FR-048: Captures actor, action, team, old_state, new_state, reason, timestamp
 *   - RULE-011: Strict audit trail on manual overrides
 *
 * Acceptance criteria covered:
 *   ✓ Valid SET_STAGE → teams.current_stage updated + audit entry with before/after
 *   ✓ Reason < 10 chars → 400
 *   ✓ Non-admin → 403
 *   ✓ Audit log old_state accurately captured before change
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { applyOverride } from "@/lib/admin/applyOverride";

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

function createJsonRequest(body: any): NextRequest {
  return new NextRequest("http://localhost:3000/api/admin/overrides", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("lib/admin/applyOverride.ts (Unit)", () => {
  let mockSupabase: any;
  let mockUpdate: ReturnType<typeof vi.fn>;
  let mockInsert: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });

    mockInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: { id: "audit-123" }, error: null }),
      }),
    });

    mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "teams") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    team_id: "W001",
                    current_stage: 1,
                    participant_1_name: "Alice",
                    participant_1_roll: "R1",
                  },
                  error: null,
                }),
              }),
            }),
            update: mockUpdate,
          };
        }
        if (table === "location_completions") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: "comp-1", location_code: "A1" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "audit_log") {
          return {
            insert: mockInsert,
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    };
  });

  it("rejects override with reason shorter than 10 characters", async () => {
    // Acceptance criterion: reason < 10 chars → 400 / error
    await expect(
      applyOverride(mockSupabase, {
        team_id: "W001",
        override_type: "SET_STAGE",
        payload: { stage: 2 },
        reason: "too short", // 9 chars!
        actor_id: "admin-1",
      })
    ).rejects.toThrow("at least 10 characters");
  });

  it("applies SET_STAGE and records old and new state in audit log", async () => {
    // Acceptance criterion: SET_STAGE → updated + audit_log with old and new stage
    const result = await applyOverride(mockSupabase, {
      team_id: "W001",
      override_type: "SET_STAGE",
      payload: { stage: 2 },
      reason: "Station equipment malfunction delayed team",
      actor_id: "admin-1",
    });

    expect(result.override_applied).toBe(true);
    expect(result.old_state).toEqual({ current_stage: 1 });
    expect(result.new_state).toEqual({ current_stage: 2 });

    expect(mockUpdate).toHaveBeenCalledWith({ current_stage: 2 });
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_id: "admin-1",
        action: "ADMIN_OVERRIDE_SET_STAGE",
        team_id: "W001",
        old_state: { current_stage: 1 },
        new_state: { current_stage: 2 },
        metadata: expect.objectContaining({
          reason: "Station equipment malfunction delayed team",
        }),
      })
    );
  });

  it("applies CORRECT_TEAM_MEMBER and captures old participant details", async () => {
    const result = await applyOverride(mockSupabase, {
      team_id: "W001",
      override_type: "CORRECT_TEAM_MEMBER",
      payload: { position: 1, name: "Alice Corrected", roll: "R99" },
      reason: "Correcting spelling typo in team registration",
      actor_id: "admin-1",
    });

    expect(result.override_applied).toBe(true);
    expect(result.old_state).toEqual({
      position: 1,
      name: "Alice",
      roll: "R1",
    });
    expect(result.new_state).toEqual({
      position: 1,
      name: "Alice Corrected",
      roll: "R99",
    });
  });
});

describe("POST /api/admin/overrides (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when user is not super_admin", async () => {
    // Acceptance criterion: Non-admin → 403
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-1" } },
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

    const { POST } = await import("@/app/api/admin/overrides/route");
    const req = createJsonRequest({
      team_id: "W001",
      override_type: "SET_STAGE",
      payload: { stage: 2 },
      reason: "Correcting stage release issue",
    });
    const res = await POST(req);

    expect(res.status).toBe(403);
  });

  it("returns 400 when reason is shorter than 10 characters", async () => {
    // Acceptance criterion: empty or short reason → 400
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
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

    const { POST } = await import("@/app/api/admin/overrides/route");
    const req = createJsonRequest({
      team_id: "W001",
      override_type: "SET_STAGE",
      payload: { stage: 2 },
      reason: "Fix bug", // Only 7 chars
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("INVALID_REASON");
  });
});
