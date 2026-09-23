/**
 * TASK-028 — Tests for Pavilion Team Lookup & Full Status Screen.
 *
 * Requirements satisfied:
 *   - FR-028: Pavilion Operator enters Team ID to retrieve complete digital progress across all 6 locations
 *   - FR-029: System displays 6-location completion status, remedial status, and stage progression state
 *   - FR-025: Prominent pending remedial task display
 *   - NFR-013: Server-side rendering without spinners after initial load
 *
 * Acceptance criteria covered:
 *   ✓ LocationStatusGrid correctly renders all 6 locations with statuses (NORMAL_COMPLETE, REMEDIAL_PENDING, REMEDIAL_COMPLETE, NOT_COMPLETE)
 *   ✓ Displays IST timestamp on completed stations
 *   ✓ Displays all 3 participant names and roll numbers for physical verification
 *   ✓ Displays prominent warning banner for pending remedial tasks
 *   ✓ Shows RELEASE STAGE button when current stage is verified complete
 *   ✓ Hides RELEASE STAGE button when current stage is incomplete
 *   ✓ Shows RECORD FINAL FINISH button when Stage 3 is complete
 *   ✓ Shows replacement card and discrepancy action buttons
 *   ✓ Handles unknown team ID cleanly with 404 UI
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  LocationStatusGrid,
  LOCATION_NAMES,
} from "@/components/pavilion/LocationStatusGrid";
import { PavilionTeamStatus } from "@/components/pavilion/PavilionTeamStatus";
import type { TeamStatusResult } from "@/lib/teams/getTeamStatus";

// Mock next/navigation
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/pavilion",
}));

// Mock Supabase server client
const mockFrom = vi.fn();
const mockGetUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock sample team status data
function createSampleStatusResult(
  overrides?: Partial<TeamStatusResult>
): TeamStatusResult {
  return {
    team: {
      team_id: "W001",
      route: "WHITE",
      current_stage: 1,
      finished_at: null,
      participants: [
        { name: "Alice Smith", roll: "211CS001" },
        { name: "Bob Jones", roll: "211CS002" },
        { name: "Charlie Brown", roll: null },
      ],
      ...overrides?.team,
    },
    locations: {
      A1: "NORMAL_COMPLETE",
      A2: "NORMAL_COMPLETE",
      B1: "NOT_COMPLETE",
      B2: "NOT_COMPLETE",
      C1: "NOT_COMPLETE",
      C2: "NOT_COMPLETE",
      ...overrides?.locations,
    },
    location_details: {
      A1: {
        status: "NORMAL_COMPLETE",
        has_normal: true,
        has_remedial: false,
        completed_at: "2026-09-23T10:15:00.000Z",
      },
      A2: {
        status: "NORMAL_COMPLETE",
        has_normal: true,
        has_remedial: false,
        completed_at: "2026-09-23T10:45:00.000Z",
      },
      B1: { status: "NOT_COMPLETE", has_normal: false, has_remedial: false },
      B2: { status: "NOT_COMPLETE", has_normal: false, has_remedial: false },
      C1: { status: "NOT_COMPLETE", has_normal: false, has_remedial: false },
      C2: { status: "NOT_COMPLETE", has_normal: false, has_remedial: false },
      ...overrides?.location_details,
    },
    pending_remedials: overrides?.pending_remedials ?? [],
    stage_state: {
      current_stage: 1,
      is_stage_complete: true,
      is_finished: false,
      transitions: [],
      ...overrides?.stage_state,
    },
  };
}

describe("components/pavilion/LocationStatusGrid", () => {
  it("renders all 6 campus location cards with codes and names", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <LocationStatusGrid
        locations={status.locations}
        locationDetails={status.location_details}
        pendingRemedials={status.pending_remedials}
      />
    );

    // All 6 location codes present
    expect(html).toContain("A1");
    expect(html).toContain("A2");
    expect(html).toContain("B1");
    expect(html).toContain("B2");
    expect(html).toContain("C1");
    expect(html).toContain("C2");

    // All canonical location names present
    expect(html).toContain(LOCATION_NAMES.A1); // STEP
    expect(html).toContain(LOCATION_NAMES.A2); // Student Activity Centre (SAC)
    expect(html).toContain(LOCATION_NAMES.B1); // LHC-D
    expect(html).toContain(LOCATION_NAMES.B2); // New Sports Complex
    expect(html).toContain(LOCATION_NAMES.C1); // CSE Department
    expect(html).toContain(LOCATION_NAMES.C2); // Silver Jubilee Auditorium (SJA)
  });

  it("renders COMPLETE ✓ badge for normal completions", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <LocationStatusGrid
        locations={status.locations}
        locationDetails={status.location_details}
      />
    );

    expect(html).toContain("COMPLETE ✓");
    expect(html).toContain("NOT COMPLETE ✗");
  });

  it("renders REMEDIAL PENDING ⚠ badge when station has a pending remedial", () => {
    const status = createSampleStatusResult({
      locations: {
        A1: "NOT_COMPLETE",
        A2: "NOT_COMPLETE",
        B1: "NOT_COMPLETE",
        B2: "NOT_COMPLETE",
        C1: "NOT_COMPLETE",
        C2: "NOT_COMPLETE",
      },
      pending_remedials: [
        {
          id: "rem-1",
          failed_location: "A1",
          remedial_location: "B2",
          status: "PENDING",
        },
      ],
    });

    const html = renderToStaticMarkup(
      <LocationStatusGrid
        locations={status.locations}
        locationDetails={status.location_details}
        pendingRemedials={status.pending_remedials}
      />
    );

    expect(html).toContain("REMEDIAL PENDING ⚠");
    expect(html).toContain("Assigned Remedial Station");
  });

  it("renders REMEDIAL COMPLETE ✓ badge when only remedial was completed", () => {
    const status = createSampleStatusResult({
      locations: {
        A1: "REMEDIAL_COMPLETE",
        A2: "NOT_COMPLETE",
        B1: "NOT_COMPLETE",
        B2: "NOT_COMPLETE",
        C1: "NOT_COMPLETE",
        C2: "NOT_COMPLETE",
      },
    });

    const html = renderToStaticMarkup(
      <LocationStatusGrid
        locations={status.locations}
        locationDetails={status.location_details}
      />
    );

    expect(html).toContain("REMEDIAL COMPLETE ✓");
  });

  it("displays completion timestamp in IST for completed locations", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <LocationStatusGrid
        locations={status.locations}
        locationDetails={status.location_details}
      />
    );

    // 10:15 UTC -> 15:45 IST
    expect(html).toContain("IST");
  });
});

describe("components/pavilion/PavilionTeamStatus", () => {
  it("renders team identity, route, and current stage", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("W001");
    expect(html).toContain("WHITE");
    expect(html).toContain("Stage 1");
  });

  it("renders all 3 participants for physical verification (FR-017)", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("Alice Smith");
    expect(html).toContain("211CS001");
    expect(html).toContain("Bob Jones");
    expect(html).toContain("211CS002");
    expect(html).toContain("Charlie Brown");
    expect(html).toContain("Must be exactly 3 members");
  });

  it("renders pending remedial warning banner with alert role (FR-025)", () => {
    const status = createSampleStatusResult({
      pending_remedials: [
        {
          id: "rem-101",
          failed_location: "B1",
          remedial_location: "C2",
          status: "PENDING",
        },
      ],
    });

    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("PENDING REMEDIAL TASK REQUIRED");
    expect(html).toContain("role=\"alert\"");
    expect(html).toContain("LHC-D");
    expect(html).toContain("Silver Jubilee Auditorium (SJA)");
  });

  it("renders RELEASE STAGE 2 button when Stage 1 is complete", () => {
    const status = createSampleStatusResult({
      team: {
        team_id: "W001",
        route: "WHITE",
        current_stage: 1,
        finished_at: null,
        participants: [],
      },
      stage_state: {
        current_stage: 1,
        is_stage_complete: true,
        is_finished: false,
        transitions: [],
      },
    });

    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("RELEASE STAGE 2");
    expect(html).toContain("Stage 1 Complete!");
  });

  it("does NOT render RELEASE STAGE button when stage is incomplete", () => {
    const status = createSampleStatusResult({
      team: {
        team_id: "W001",
        route: "WHITE",
        current_stage: 1,
        finished_at: null,
        participants: [],
      },
      stage_state: {
        current_stage: 1,
        is_stage_complete: false,
        is_finished: false,
        transitions: [],
      },
    });

    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).not.toContain("RELEASE STAGE 2");
    expect(html).toContain("Stage 1 in progress");
  });

  it("renders RECORD FINAL FINISH button when Stage 3 is complete and not finished", () => {
    const status = createSampleStatusResult({
      team: {
        team_id: "W001",
        route: "WHITE",
        current_stage: 3,
        finished_at: null,
        participants: [],
      },
      stage_state: {
        current_stage: 3,
        is_stage_complete: true,
        is_finished: false,
        transitions: [],
      },
    });

    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("RECORD FINAL FINISH");
    expect(html).toContain("Stage 3 Verified Complete!");
  });

  it("renders finished banner when team has finished_at timestamp", () => {
    const status = createSampleStatusResult({
      team: {
        team_id: "W001",
        route: "WHITE",
        current_stage: 3,
        finished_at: "2026-09-23T12:00:00.000Z",
        participants: [],
      },
      stage_state: {
        current_stage: 3,
        is_stage_complete: true,
        is_finished: true,
        transitions: [],
      },
    });

    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("Official Event Finish Recorded");
    expect(html).toContain("FINISHED");
    expect(html).not.toContain("RELEASE STAGE");
    expect(html).not.toContain("RECORD FINAL FINISH");
  });

  it("always renders secondary operational action buttons", () => {
    const status = createSampleStatusResult();
    const html = renderToStaticMarkup(
      <PavilionTeamStatus statusResult={status} />
    );

    expect(html).toContain("Issue Replacement Card");
    expect(html).toContain("Log Card Discrepancy");
  });
});

describe("app/(pavilion)/pavilion/team/[team_id]/page.tsx (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders 404 message when team does not exist", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: null,
          }),
        }),
      }),
    });

    const { default: PavilionTeamPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/page"
    );

    const jsx = await PavilionTeamPage({
      params: Promise.resolve({ team_id: "UNKNOWN_99" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Team &#x27;UNKNOWN_99&#x27; Not Found");
    expect(html).toContain("Try Another Team ID");
  });

  it("renders full team status when team exists", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teams") {
        return {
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
                  participant_2_roll: null,
                  participant_3_name: "Charlie",
                  participant_3_roll: "211CS003",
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
            eq: vi.fn().mockResolvedValue({
              data: [
                {
                  location_code: "A1",
                  completion_type: "NORMAL",
                  completed_at: "2026-09-23T10:00:00Z",
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === "remedial_assignments") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "stage_transitions") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      };
    });

    const { default: PavilionTeamPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/page"
    );

    const jsx = await PavilionTeamPage({
      params: Promise.resolve({ team_id: "w001" }), // lowercase param should be normalized to uppercase
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("W001");
    expect(html).toContain("WHITE");
    expect(html).toContain("Alice");
    expect(html).toContain("COMPLETE ✓");
  });
});
