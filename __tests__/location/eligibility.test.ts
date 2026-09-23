/**
 * TASK-019 — Tests for Location Eligibility Check API and checkEligibility logic.
 *
 * Requirements satisfied:
 *   - FR-018: Determine whether team is authorized to play at current location
 *   - FR-019: Operator sees specific reason; participant sees "Wrong Location"
 *   - FR-020: Pending remedial displayed prominently but does not block other eligible locations
 *   - FR-036 / FR-039: Controlled state transitions enforced at backend layer
 *   - FR-040: Remedial status tracked per location; does not block other eligible locations
 *   - RULE-003: Cannot play outside current stage except via remedial assignment
 *   - RULE-004: Remedial location only accessible when explicitly assigned (PENDING)
 *   - RULE-005: Location cannot have multiple NORMAL completions per team
 *   - RULE-015: Pending remedial for location X does not block location Y in same stage
 *
 * Acceptance criteria covered:
 *   ✓ White route at B1, Stage 1 complete → AUTHORIZED
 *   ✓ White route at B1, Stage 1 incomplete → NOT_AUTHORIZED, PREVIOUS_STAGE_INCOMPLETE
 *   ✓ Already completed B1 → NOT_AUTHORIZED, ALREADY_COMPLETED
 *   ✓ Pending remedial at A1, checking B2 → AUTHORIZED (remedial for A1 doesn't block B2)
 *   ✓ Visiting assigned remedial location → AUTHORIZED_AS_REMEDIAL
 *   ✓ Milk route operator at B1 (Stage 1 location) correctly resolved
 *   ✓ Unauthenticated request → 401
 *   ✓ Unauthorized role (pavilion_operator) → 403
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  checkEligibility,
  type EligibilityResult,
} from "@/lib/eligibility/checkEligibility";
import type {
  RawTeamRecord,
  RawCompletionRecord,
  RawRemedialRecord,
} from "@/lib/teams/getTeamStatus";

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
  const url = new URL("http://localhost:3000/api/location/eligibility");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ─── Unit Tests: checkEligibility ─────────────────────────────────────────────

describe("lib/eligibility/checkEligibility.ts (Unit)", () => {
  const baseWhiteTeam: RawTeamRecord = {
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

  const baseMilkTeam: RawTeamRecord = {
    team_id: "M001",
    route: "MILK",
    current_stage: 1,
    finished_at: null,
    participant_1_name: "Diana",
    participant_1_roll: null,
    participant_2_name: "Evan",
    participant_2_roll: null,
    participant_3_name: "Fiona",
    participant_3_roll: null,
  };

  // Scenario 1: Team not found
  it("Scenario 1 [TEAM_NOT_FOUND]: returns NOT_AUTHORIZED when team is null", () => {
    const res = checkEligibility({
      team: null,
      station: "A1",
    });

    expect(res.authorized).toBe(false);
    expect(res.status).toBe("NOT_AUTHORIZED");
    expect(res.reason).toBe("TEAM_NOT_FOUND");
    expect(res.participant_message).toBe("Team ID not found");
    expect(res.team).toBeNull();
  });

  // Scenario 2: Event finished
  it("Scenario 2 [EVENT_FINISHED]: returns NOT_AUTHORIZED when team has finished_at", () => {
    const res = checkEligibility({
      team: { ...baseWhiteTeam, finished_at: "2026-09-23T12:00:00Z" },
      station: "A1",
    });

    expect(res.authorized).toBe(false);
    expect(res.status).toBe("NOT_AUTHORIZED");
    expect(res.reason).toBe("EVENT_FINISHED");
    expect(res.participant_message).toBe("Wrong Location");
  });

  // Scenario 3: Wrong stage
  it("Scenario 3 [WRONG_STAGE]: returns NOT_AUTHORIZED when station is not in current stage", () => {
    // White route Stage 1 is A1 + A2. Visiting C1 (Stage 3) is invalid.
    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 1 },
      station: "C1",
    });

    expect(res.authorized).toBe(false);
    expect(res.status).toBe("NOT_AUTHORIZED");
    expect(res.reason).toBe("WRONG_STAGE");
    expect(res.operator_message).toContain("Station C1 is not in Team's current stage");
    expect(res.participant_message).toBe("Wrong Location");
  });

  // Scenario 4: Previous stage incomplete
  it("Scenario 4 [PREVIOUS_STAGE_INCOMPLETE]: returns NOT_AUTHORIZED when previous stage lacks normal completions", () => {
    // Acceptance criterion: White route at B1, Stage 1 incomplete → NOT_AUTHORIZED, PREVIOUS_STAGE_INCOMPLETE
    // White route Stage 2 is B1 + B2. Stage 1 (A1 + A2) has only A1 completed.
    const completions: RawCompletionRecord[] = [
      { location_code: "A1", completion_type: "NORMAL" },
      // A2 is NOT completed
    ];

    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "B1",
      completions,
    });

    expect(res.authorized).toBe(false);
    expect(res.status).toBe("NOT_AUTHORIZED");
    expect(res.reason).toBe("PREVIOUS_STAGE_INCOMPLETE");
    expect(res.operator_message).toContain("Previous stage (Stage 1) has incomplete stations");
    expect(res.participant_message).toBe("Wrong Location");
  });

  // Scenario 5: Already completed
  it("Scenario 5 [ALREADY_COMPLETED]: returns NOT_AUTHORIZED when station has NORMAL completion", () => {
    // Acceptance criterion: Already completed B1 → NOT_AUTHORIZED, ALREADY_COMPLETED
    const completions: RawCompletionRecord[] = [
      { location_code: "A1", completion_type: "NORMAL" },
      { location_code: "A2", completion_type: "NORMAL" },
      { location_code: "B1", completion_type: "NORMAL" },
    ];

    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "B1",
      completions,
    });

    expect(res.authorized).toBe(false);
    expect(res.status).toBe("NOT_AUTHORIZED");
    expect(res.reason).toBe("ALREADY_COMPLETED");
    expect(res.operator_message).toContain("Team has already completed station B1");
    expect(res.participant_message).toBe("Wrong Location");
  });

  // Scenario 6: Visiting assigned remedial location
  it("Scenario 6 [AUTHORIZED_AS_REMEDIAL]: returns AUTHORIZED_AS_REMEDIAL when visiting assigned pending remedial", () => {
    // Acceptance criterion: Visiting assigned remedial location → AUTHORIZED_AS_REMEDIAL
    // White route team in Stage 2 failed B1, assigned remedial at A1 (Stage 1 loc)
    const remedialAssignments: RawRemedialRecord[] = [
      {
        id: "rem-1",
        failed_location: "B1",
        remedial_location: "A1",
        status: "PENDING",
      },
    ];

    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "A1", // A1 is outside Stage 2, but has PENDING remedial
      remedialAssignments,
    });

    expect(res.authorized).toBe(true);
    expect(res.status).toBe("AUTHORIZED_AS_REMEDIAL");
    expect(res.reason).toBe("REMEDIAL_VISIT");
    expect(res.operator_message).toContain("Authorized for remedial task (failed at B1)");
  });

  // Scenario 7: Authorized for normal play
  it("Scenario 7 [AUTHORIZED]: returns AUTHORIZED when previous stage is complete and station is in current stage", () => {
    // Acceptance criterion: White route at B1, Stage 1 complete → AUTHORIZED
    const completions: RawCompletionRecord[] = [
      { location_code: "A1", completion_type: "NORMAL" },
      { location_code: "A2", completion_type: "NORMAL" },
    ];

    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "B1",
      completions,
    });

    expect(res.authorized).toBe(true);
    expect(res.status).toBe("AUTHORIZED");
    expect(res.operator_message).toContain("Authorized to play at station B1");
    expect(res.participant_message).toBe("Authorized");
  });

  // Scenario 8: Pending remedial does NOT block other eligible location
  it("Scenario 8 [RULE-015]: pending remedial for location X does NOT block location Y in same stage", () => {
    // Acceptance criterion: Pending remedial at A1, checking B2 → AUTHORIZED (remedial for A1 doesn't block B2)
    const completions: RawCompletionRecord[] = [
      { location_code: "A1", completion_type: "NORMAL" },
      { location_code: "A2", completion_type: "NORMAL" },
    ];

    const remedialAssignments: RawRemedialRecord[] = [
      {
        id: "rem-99",
        failed_location: "B1",
        remedial_location: "A1",
        status: "PENDING",
      },
    ];

    // Team visits B2 (their other Stage 2 location)
    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "B2",
      completions,
      remedialAssignments,
    });

    expect(res.authorized).toBe(true);
    expect(res.status).toBe("AUTHORIZED");
    expect(res.pending_remedials).toHaveLength(1);
    expect(res.pending_remedials[0].remedial_location).toBe("A1");
  });

  // Scenario 9: Coincidental remedial location in current stage handled without double-authorizing
  it("Scenario 9 [Coincidence edge case]: if station has PENDING remedial, resolves as AUTHORIZED_AS_REMEDIAL", () => {
    const remedialAssignments: RawRemedialRecord[] = [
      {
        id: "rem-100",
        failed_location: "B2",
        remedial_location: "B1", // remedial is also at B1
        status: "PENDING",
      },
    ];

    const res = checkEligibility({
      team: { ...baseWhiteTeam, current_stage: 2 },
      station: "B1",
      remedialAssignments,
    });

    expect(res.authorized).toBe(true);
    expect(res.status).toBe("AUTHORIZED_AS_REMEDIAL");
  });

  // Scenario 10: Milk route Stage 1 locations (B1 + B2)
  it("Scenario 10 [Milk route mapping]: Milk route team in Stage 1 authorized at B1 and B2", () => {
    const resB1 = checkEligibility({
      team: baseMilkTeam,
      station: "B1",
    });
    expect(resB1.authorized).toBe(true);
    expect(resB1.status).toBe("AUTHORIZED");

    const resB2 = checkEligibility({
      team: baseMilkTeam,
      station: "B2",
    });
    expect(resB2.authorized).toBe(true);
    expect(resB2.status).toBe("AUTHORIZED");

    // A1 is Stage 3 for Milk route → WRONG_STAGE
    const resA1 = checkEligibility({
      team: baseMilkTeam,
      station: "A1",
    });
    expect(resA1.authorized).toBe(false);
    expect(resA1.status).toBe("NOT_AUTHORIZED");
    expect(resA1.reason).toBe("WRONG_STAGE");
  });
});

// ─── Integration Tests: POST /api/location/eligibility ────────────────────────

describe("POST /api/location/eligibility (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/location/eligibility/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is a pavilion_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-1" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator", assigned_station: null },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/location/eligibility/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("FORBIDDEN");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-1" } },
    });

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
      return {};
    });

    const { POST } = await import("@/app/api/location/eligibility/route");
    const req = createJsonPostRequest({});
    const res = await POST(req);

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
  });

  it("derives station from operator profile and correctly authorizes Milk route team at B1", async () => {
    // Acceptance criterion: Integration: Milk route operator at B1 (Stage 1 location) correctly resolved
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-b1" } },
    });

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
                data: {
                  team_id: "M001",
                  route: "MILK",
                  current_stage: 1,
                  finished_at: null,
                  participant_1_name: "Diana",
                  participant_1_roll: null,
                  participant_2_name: "Evan",
                  participant_2_roll: null,
                  participant_3_name: "Fiona",
                  participant_3_roll: null,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "location_completions") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        };
      }
      if (table === "remedial_assignments") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/location/eligibility/route");
    const req = createJsonPostRequest({ team_id: "M001" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    const body: EligibilityResult = await res.json();

    expect(body.authorized).toBe(true);
    expect(body.status).toBe("AUTHORIZED");
    expect(body.station).toBe("B1");
    expect(body.team?.team_id).toBe("M001");
    expect(body.team?.route).toBe("MILK");
  });
});
