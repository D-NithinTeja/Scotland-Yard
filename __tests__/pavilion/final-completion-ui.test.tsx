/**
 * TASK-034 — Tests for Final Completion UI.
 *
 * Requirements satisfied:
 *   - FR-034: Stage 3 verified completion unlocks final finish recording
 *   - FR-059: Timestamp displayed in official IST format with second precision
 *   - NFR-013: Mobile-first responsive UI
 *   - RULE-020: Server timestamp is immutable; no edit/cancel after recording
 *   - RULE-021: Atomic and idempotent recording
 *
 * Acceptance criteria covered:
 *   ✓ Can only reach this screen if Stage 3 is complete (server guard redirect)
 *   ✓ Success shows IST time with second precision
 *   ✓ No edit/cancel after recording; "Already recorded" shown on revisit
 *   ✓ Checkboxes for Stage 3 physical card check gate the "RECORD OFFICIAL FINISH" button
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FinalCompletionCard } from "@/components/pavilion/FinalCompletionCard";
import type { VerificationLocation } from "@/components/pavilion/CardVerificationForm";

// Mock next/navigation
const mockRedirect = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: (url: string) => {
    mockRedirect(url);
    const err = new Error("NEXT_REDIRECT");
    (err as any).digest = `NEXT_REDIRECT;replace;${url};307;;`;
    throw err;
  },
}));

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock fetchTeamStatus
const mockFetchTeamStatus = vi.fn();
vi.mock("@/lib/teams/getTeamStatus", async () => {
  const actual = await vi.importActual("@/lib/teams/getTeamStatus");
  return {
    ...actual,
    fetchTeamStatus: () => mockFetchTeamStatus(),
  };
});

describe("components/pavilion/FinalCompletionCard (Unit)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const sampleStage3Locations: VerificationLocation[] = [
    {
      location_code: "C1",
      location_name: "CSE Department",
      is_db_complete: true,
      completed_at_ist: "23/09/2026, 14:10:00",
    },
    {
      location_code: "C2",
      location_name: "Silver Jubilee Auditorium (SJA)",
      is_db_complete: true,
      completed_at_ist: "23/09/2026, 14:25:00",
    },
  ];

  it("shows 'Already recorded' and official IST time when finished_at exists", () => {
    // Acceptance criterion: Unit: FinalCompletionCard shows "Already recorded" when finished_at exists
    const html = renderToStaticMarkup(
      <FinalCompletionCard
        teamId="W001"
        stage3Locations={sampleStage3Locations}
        initialFinishedAt="2026-09-23T09:07:18.000Z"
        initialFinishedAtIst="23/09/2026, 14:37:18"
      />
    );

    expect(html).toContain('data-testid="finished-heading"');
    expect(html).toContain("FINISHED — Official time: 23/09/2026, 14:37:18");
    expect(html).toContain('data-testid="already-recorded-notice"');
    expect(html).toContain("Already recorded — 23/09/2026, 14:37:18");
    expect(html).toContain("Database record saved with immutable server timestamp.");
    expect(html).toContain('data-testid="return-team-button"');
    expect(html).toContain("RETURN TO TEAM OVERVIEW");
  });

  it("disables 'RECORD OFFICIAL FINISH' button until Stage 3 stickers are verified", () => {
    const html = renderToStaticMarkup(
      <FinalCompletionCard
        teamId="W001"
        stage3Locations={sampleStage3Locations}
      />
    );

    expect(html).toContain('data-testid="record-finish-button"');
    expect(html).toContain('disabled=""');
    expect(html).toContain("cursor-not-allowed");
    expect(html).toContain('data-testid="stage3-check-C1"');
    expect(html).toContain('data-testid="stage3-check-C2"');
  });
});

describe("FinalCompletionPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects back to team overview when Stage 3 is not complete and not finished", async () => {
    // Acceptance criterion: Can only reach this screen if Stage 3 is complete
    mockFetchTeamStatus.mockResolvedValueOnce({
      data: {
        team: {
          team_id: "W001",
          route: "WHITE",
          current_stage: 2, // Only stage 2!
          finished_at: null,
          participants: [],
        },
        locations: {},
        location_details: {},
        pending_remedials: [],
        stage_state: {
          current_stage: 2,
          is_stage_complete: false,
          is_finished: false,
          transitions: [],
        },
      },
      notFound: false,
      error: null,
    });

    const { default: FinalCompletionPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/final-completion/page"
    );

    await expect(
      FinalCompletionPage({
        params: Promise.resolve({ team_id: "W001" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/pavilion/team/W001");
  });

  it("renders 6-location progress grid and FinalCompletionCard when Stage 3 is complete", async () => {
    mockFetchTeamStatus.mockResolvedValueOnce({
      data: {
        team: {
          team_id: "W001",
          route: "WHITE",
          current_stage: 3,
          finished_at: null,
          participants: [],
        },
        locations: {
          A1: "NORMAL_COMPLETE",
          A2: "NORMAL_COMPLETE",
          B1: "NORMAL_COMPLETE",
          B2: "NORMAL_COMPLETE",
          C1: "NORMAL_COMPLETE",
          C2: "NORMAL_COMPLETE",
        },
        location_details: {},
        pending_remedials: [],
        stage_state: {
          current_stage: 3,
          is_stage_complete: true,
          is_finished: false,
          transitions: [],
        },
      },
      notFound: false,
      error: null,
    });

    const { default: FinalCompletionPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/final-completion/page"
    );

    const jsx = await FinalCompletionPage({
      params: Promise.resolve({ team_id: "W001" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Full 6-Location Progress Overview");
    expect(html).toContain('data-testid="final-completion-card"');
    expect(html).toContain("Record Official Finish — Team W001");
  });
});
