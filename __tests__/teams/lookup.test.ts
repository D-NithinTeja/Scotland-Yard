/**
 * TASK-014 — Tests for Team Lookup API and getTeamStatus calculation.
 *
 * Requirements satisfied:
 *   - FR-016: Location Operator enters Team ID to retrieve identity and current status
 *   - FR-017: System displays participant names and roll numbers for identity verification
 *   - FR-025: Pending remedial visible on team record everywhere team is searched
 *   - FR-028: Pavilion Operator enters Team ID to retrieve complete digital progress
 *   - FR-029: Pavilion displays all location statuses, remedial status, and stage progression state
 *
 * Acceptance criteria covered:
 *   ✓ Correct status for team with mixed completions and pending remedial
 *   ✓ 404 for unknown team_id
 *   ✓ pending_remedials only includes PENDING assignments (not COMPLETED)
 *   ✓ REMEDIAL_COMPLETE is distinct from NORMAL_COMPLETE
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  computeLocationStatuses,
  computeTeamStatus,
  type RawTeamRecord,
  type RawCompletionRecord,
  type RawRemedialRecord,
} from "@/lib/teams/getTeamStatus";

// ─── Unit Tests: getTeamStatus logic ──────────────────────────────────────────

describe("lib/teams/getTeamStatus.ts (Unit)", () => {
  const mockTeam: RawTeamRecord = {
    team_id: "W001",
    route: "WHITE",
    current_stage: 1,
    finished_at: null,
    participant_1_name: "Alice",
    participant_1_roll: "211CS001",
    participant_2_name: "Bob",
    participant_2_roll: null,
    participant_3_name: "Charlie",
    participant_3_roll: "211CS003",
  };

  describe("computeLocationStatuses", () => {
    it("returns NOT_COMPLETE for all locations when no completions exist", () => {
      const { locations } = computeLocationStatuses([]);
      expect(locations.A1).toBe("NOT_COMPLETE");
      expect(locations.A2).toBe("NOT_COMPLETE");
      expect(locations.B1).toBe("NOT_COMPLETE");
      expect(locations.B2).toBe("NOT_COMPLETE");
      expect(locations.C1).toBe("NOT_COMPLETE");
      expect(locations.C2).toBe("NOT_COMPLETE");
    });

    it("marks location as NORMAL_COMPLETE when a NORMAL completion exists", () => {
      const completions: RawCompletionRecord[] = [
        { location_code: "A1", completion_type: "NORMAL" },
      ];
      const { locations } = computeLocationStatuses(completions);
      expect(locations.A1).toBe("NORMAL_COMPLETE");
      expect(locations.A2).toBe("NOT_COMPLETE");
    });

    it("marks location as REMEDIAL_COMPLETE when only REMEDIAL completion exists (original not complete)", () => {
      // Risk/edge case: A team can have REMEDIAL completion for a location but NORMAL not yet done
      const completions: RawCompletionRecord[] = [
        { location_code: "B1", completion_type: "REMEDIAL" },
      ];
      const { locations } = computeLocationStatuses(completions);
      expect(locations.B1).toBe("REMEDIAL_COMPLETE");
      expect(locations.B1).not.toBe("NORMAL_COMPLETE");
    });

    it("prioritizes NORMAL_COMPLETE when both NORMAL and REMEDIAL exist for same location", () => {
      const completions: RawCompletionRecord[] = [
        { location_code: "A1", completion_type: "REMEDIAL" },
        { location_code: "A1", completion_type: "NORMAL" },
      ];
      const { locations } = computeLocationStatuses(completions);
      expect(locations.A1).toBe("NORMAL_COMPLETE");
    });
  });

  describe("computeTeamStatus", () => {
    it("correctly computes mixed completions and pending remedial", () => {
      // Acceptance criterion: Correct status for team with mixed completions and pending remedial
      const completions: RawCompletionRecord[] = [
        { location_code: "A1", completion_type: "NORMAL" },
        { location_code: "B1", completion_type: "REMEDIAL" },
      ];

      const remedials: RawRemedialRecord[] = [
        {
          id: "rem-1",
          failed_location: "B2",
          remedial_location: "A2",
          status: "PENDING",
        },
        {
          id: "rem-2",
          failed_location: "C1",
          remedial_location: "B1",
          status: "COMPLETED", // Should be filtered out
        },
      ];

      const result = computeTeamStatus(mockTeam, completions, remedials);

      // Verify team identity
      expect(result.team.team_id).toBe("W001");
      expect(result.team.route).toBe("WHITE");
      expect(result.team.current_stage).toBe(1);
      expect(result.team.participants).toHaveLength(3);
      expect(result.team.participants[0]).toEqual({
        name: "Alice",
        roll: "211CS001",
      });
      expect(result.team.participants[1]).toEqual({
        name: "Bob",
        roll: null,
      });

      // Verify location statuses
      expect(result.locations.A1).toBe("NORMAL_COMPLETE");
      expect(result.locations.B1).toBe("REMEDIAL_COMPLETE");
      expect(result.locations.A2).toBe("NOT_COMPLETE");
      expect(result.locations.B2).toBe("NOT_COMPLETE");

      // Acceptance criterion: pending_remedials only includes PENDING assignments (not COMPLETED)
      expect(result.pending_remedials).toHaveLength(1);
      expect(result.pending_remedials[0].failed_location).toBe("B2");
      expect(result.pending_remedials[0].status).toBe("PENDING");

      // Verify stage completion (WHITE Stage 1 needs A1 + A2 NORMAL)
      expect(result.stage_state.is_stage_complete).toBe(false);
    });

    it("evaluates is_stage_complete as true when both stage locations have NORMAL completions", () => {
      // WHITE stage 1 locations: A1 + A2
      const completions: RawCompletionRecord[] = [
        { location_code: "A1", completion_type: "NORMAL" },
        { location_code: "A2", completion_type: "NORMAL" },
      ];

      const result = computeTeamStatus(mockTeam, completions, []);
      expect(result.stage_state.is_stage_complete).toBe(true);
    });

    it("evaluates is_stage_complete as false if one location only has REMEDIAL completion", () => {
      // RULE-006: Completing remedial does NOT count as NORMAL completion for the stage
      const completions: RawCompletionRecord[] = [
        { location_code: "A1", completion_type: "NORMAL" },
        { location_code: "A2", completion_type: "REMEDIAL" },
      ];

      const result = computeTeamStatus(mockTeam, completions, []);
      expect(result.stage_state.is_stage_complete).toBe(false);
    });
  });
});

// ─── Integration Tests: POST /api/teams/lookup ───────────────────────────────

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

function createLookupRequest(body: any): NextRequest {
  const url = new URL("http://localhost:3000/api/teams/lookup");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/teams/lookup (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("Not logged in"),
    });

    const { POST } = await import("@/app/api/teams/lookup/route");
    const req = createLookupRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "operator-user-id" } },
      error: null,
    });

    const { POST } = await import("@/app/api/teams/lookup/route");
    const req = createLookupRequest({});
    const res = await POST(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
  });

  it("returns 404 when team_id does not exist", async () => {
    // Acceptance criterion: 404 for unknown team_id
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "operator-user-id" } },
      error: null,
    });

    // teams query returns null
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/teams/lookup/route");
    const req = createLookupRequest({ team_id: "W999" });
    const res = await POST(req);

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
    expect(body.error).toContain("W999");
  });

  it("returns 200 with complete status for a known team", async () => {
    // Acceptance criterion: lookup known team → correct response shape
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "operator-user-id" } },
      error: null,
    });

    // 1. teams query
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              team_id: "W001",
              route: "WHITE",
              current_stage: 1,
              finished_at: null,
              participant_1_name: "Alice",
              participant_1_roll: "211CS001",
              participant_2_name: "Bob",
              participant_2_roll: "211CS002",
              participant_3_name: "Charlie",
              participant_3_roll: "211CS003",
            },
            error: null,
          }),
        }),
      }),
    });

    // 2. location_completions query
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [
            {
              location_code: "A1",
              completion_type: "NORMAL",
              completed_at: "2026-09-23T06:00:00Z",
            },
          ],
          error: null,
        }),
      }),
    });

    // 3. remedial_assignments query
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({
            data: [],
            error: null,
          }),
        }),
      }),
    });

    // 4. stage_transitions query
    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: [],
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/teams/lookup/route");
    const req = createLookupRequest({ team_id: "w001" }); // case-insensitive input
    const res = await POST(req);

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.team.team_id).toBe("W001");
    expect(body.team.route).toBe("WHITE");
    expect(body.team.current_stage).toBe(1);
    expect(body.team.participants).toHaveLength(3);
    expect(body.locations.A1).toBe("NORMAL_COMPLETE");
    expect(body.locations.A2).toBe("NOT_COMPLETE");
    expect(body.pending_remedials).toEqual([]);
    expect(body.stage_state.is_stage_complete).toBe(false);
  });
});
