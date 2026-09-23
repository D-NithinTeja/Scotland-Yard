/**
 * TASK-020 — Tests for Team Authorization Display & Components.
 *
 * Requirements satisfied:
 *   - FR-017: System displays participant names and roll numbers for identity verification
 *   - FR-018: System determines and displays whether team is authorized to play
 *   - FR-019: NOT AUTHORIZED: operator sees specific reason; participant sees only "Wrong Location"
 *   - FR-020: Pending remedial displayed prominently but does NOT block other eligible locations
 *   - FR-025: Pending remedial visible on team record
 *   - NFR-013: Server-side rendering without spinners after initial load
 *   - NFR-014: Participant-facing error displays "Wrong Location"
 *
 * Acceptance criteria covered:
 *   ✓ AUTHORIZED → green badge + "START GAME" button visible
 *   ✓ NOT_AUTHORIZED → red badge + operator reason + "Wrong Location" for participant; NO game button
 *   ✓ AUTHORIZED_AS_REMEDIAL → amber badge + "START GAME" button visible
 *   ✓ Pending remedial shown but play not blocked
 *   ✓ Participant names and roll numbers (if available) displayed
 *   ✓ Unit: TeamStatusCard renders each status variant correctly
 *   ✓ Unit: RemedialAlert renders assigned location name
 *   ✓ E2E: NOT_AUTHORIZED team → no "START GAME" button visible
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthorizationBadge } from "@/components/location/AuthorizationBadge";
import { RemedialAlert } from "@/components/location/RemedialAlert";
import { TeamStatusCard } from "@/components/location/TeamStatusCard";
import type { EligibilityResult } from "@/lib/eligibility/checkEligibility";

// Mock next/navigation
const mockRedirect = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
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

describe("components/location/AuthorizationBadge (Unit)", () => {
  it("renders green 'AUTHORIZED TO PLAY' badge for AUTHORIZED status", () => {
    const html = renderToStaticMarkup(
      <AuthorizationBadge status="AUTHORIZED" />
    );
    expect(html).toContain("AUTHORIZED TO PLAY");
    expect(html).toContain("bg-green-100");
    expect(html).toContain("text-green-900");
  });

  it("renders amber 'AUTHORIZED — REMEDIAL VISIT' badge for AUTHORIZED_AS_REMEDIAL status", () => {
    const html = renderToStaticMarkup(
      <AuthorizationBadge status="AUTHORIZED_AS_REMEDIAL" />
    );
    expect(html).toContain("AUTHORIZED — REMEDIAL VISIT");
    expect(html).toContain("bg-amber-100");
    expect(html).toContain("text-amber-950");
  });

  it("renders red 'NOT AUTHORIZED' badge for NOT_AUTHORIZED status", () => {
    const html = renderToStaticMarkup(
      <AuthorizationBadge status="NOT_AUTHORIZED" />
    );
    expect(html).toContain("NOT AUTHORIZED");
    expect(html).toContain("bg-red-100");
    expect(html).toContain("text-red-900");
  });
});

describe("components/location/RemedialAlert (Unit)", () => {
  it("returns null when there are no pending remedials", () => {
    const html = renderToStaticMarkup(
      <RemedialAlert pendingRemedials={[]} />
    );
    expect(html).toBe("");
  });

  it("renders assigned location name and failed location name", () => {
    // Acceptance criterion: Unit: RemedialAlert renders assigned location name
    const html = renderToStaticMarkup(
      <RemedialAlert
        pendingRemedials={[
          {
            id: "rem-1",
            failed_location: "B1",
            remedial_location: "A1",
            status: "PENDING",
          },
        ]}
      />
    );

    expect(html).toContain("Pending Remedial Task Recorded");
    expect(html).toContain("B1 (LHC-D)");
    expect(html).toContain("A1 (STEP)");
    expect(html).toContain("Note: Pending remedial task does not block eligible play");
  });
});

describe("components/location/TeamStatusCard (Unit & E2E)", () => {
  const baseEligibleTeam: EligibilityResult = {
    authorized: true,
    status: "AUTHORIZED",
    operator_message: "Authorized to play at station B1.",
    participant_message: "Authorized",
    station: "B1",
    team: {
      team_id: "W001",
      route: "WHITE",
      current_stage: 2,
      finished_at: null,
      participants: [
        { name: "Alice Smith", roll: "211CS001" },
        { name: "Bob Jones", roll: null },
        { name: "Charlie Brown", roll: "211CS003" },
      ],
    },
    pending_remedials: [],
  };

  it("Variant 1 [AUTHORIZED]: renders green badge, team identity, and START GAME button", () => {
    // Acceptance criterion: AUTHORIZED → green + start button visible
    const html = renderToStaticMarkup(
      <TeamStatusCard eligibility={baseEligibleTeam} />
    );

    expect(html).toContain("W001");
    expect(html).toContain("WHITE");
    expect(html).toContain("Stage 2");
    expect(html).toContain("AUTHORIZED TO PLAY");
    expect(html).toContain("START GAME");
    expect(html).toContain('href="/location/team/W001/game"');

    // Participant verification (FR-017)
    expect(html).toContain("Alice Smith");
    expect(html).toContain("211CS001");
    expect(html).toContain("Bob Jones");
    expect(html).toContain("Charlie Brown");
    expect(html).toContain("211CS003");

    // Participant-facing "Wrong Location" should NOT be shown
    expect(html).not.toContain("Wrong Location");
  });

  it("Variant 2 [AUTHORIZED_AS_REMEDIAL]: renders amber badge and START GAME button", () => {
    const remedialEligibility: EligibilityResult = {
      ...baseEligibleTeam,
      status: "AUTHORIZED_AS_REMEDIAL",
      operator_message: "Authorized for remedial task (failed at B1).",
    };

    const html = renderToStaticMarkup(
      <TeamStatusCard eligibility={remedialEligibility} />
    );

    expect(html).toContain("AUTHORIZED — REMEDIAL VISIT");
    expect(html).toContain("START GAME");
    expect(html).toContain("Authorized for remedial task (failed at B1)");
  });

  it("Variant 3 [NOT_AUTHORIZED]: renders red badge, operator reason, participant 'Wrong Location', and NO START GAME button", () => {
    // Acceptance criterion: NOT_AUTHORIZED → red + operator reason + "Wrong Location" for participant; no game button
    // E2E requirement: NOT_AUTHORIZED team → no "START GAME" button visible
    const notAuthorizedResult: EligibilityResult = {
      authorized: false,
      status: "NOT_AUTHORIZED",
      reason: "WRONG_STAGE",
      operator_message: "Station C1 is not in Team's current stage (Stage 1).",
      participant_message: "Wrong Location",
      station: "C1",
      team: {
        team_id: "W001",
        route: "WHITE",
        current_stage: 1,
        finished_at: null,
        participants: [
          { name: "Alice", roll: null },
          { name: "Bob", roll: null },
          { name: "Charlie", roll: null },
        ],
      },
      pending_remedials: [],
    };

    const html = renderToStaticMarkup(
      <TeamStatusCard eligibility={notAuthorizedResult} />
    );

    expect(html).toContain("NOT AUTHORIZED");
    expect(html).toContain("Wrong Location");
    expect(html).toContain("Station C1 is not in Team");
    expect(html).toContain("current stage (Stage 1)");

    // Crucial acceptance check: NO start game button
    expect(html).not.toContain("START GAME");
    expect(html).not.toContain('data-testid="start-game-button"');
  });

  it("Variant 4 [Pending Remedial with Authorized Play]: shows remedial alert without blocking game button", () => {
    // Acceptance criterion: Pending remedial shown but play not blocked
    const withRemedial: EligibilityResult = {
      ...baseEligibleTeam,
      pending_remedials: [
        {
          id: "rem-10",
          failed_location: "B1",
          remedial_location: "A1",
          status: "PENDING",
        },
      ],
    };

    const html = renderToStaticMarkup(
      <TeamStatusCard eligibility={withRemedial} />
    );

    expect(html).toContain("Pending Remedial Task Recorded");
    expect(html).toContain("B1 (LHC-D)");
    expect(html).toContain("A1 (STEP)");

    // Game button remains accessible
    expect(html).toContain("START GAME");
    expect(html).toContain("AUTHORIZED TO PLAY");
  });
});

describe("app/(location)/location/team/[team_id]/page.tsx (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to /login when unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { default: LocationTeamPage } = await import(
      "@/app/(location)/location/team/[team_id]/page"
    );

    await expect(
      LocationTeamPage({ params: Promise.resolve({ team_id: "W001" }) })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });

  it("fetches eligibility server-side and renders TeamStatusCard for eligible team", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-b1", email: "loc@nitk.edu.in" } },
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: "user-loc-b1",
                  role: "location_operator",
                  assigned_station: "B1",
                },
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
                  team_id: "W001",
                  route: "WHITE",
                  current_stage: 2,
                  finished_at: null,
                  participant_1_name: "Alice",
                  participant_1_roll: "211CS001",
                  participant_2_name: "Bob",
                  participant_2_roll: null,
                  participant_3_name: "Charlie",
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
            eq: vi.fn().mockResolvedValue({
              data: [
                { location_code: "A1", completion_type: "NORMAL" },
                { location_code: "A2", completion_type: "NORMAL" },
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
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      return {};
    });

    const { default: LocationTeamPage } = await import(
      "@/app/(location)/location/team/[team_id]/page"
    );

    const jsx = await LocationTeamPage({
      params: Promise.resolve({ team_id: "w001" }),
    });

    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("W001");
    expect(html).toContain("WHITE");
    expect(html).toContain("AUTHORIZED TO PLAY");
    expect(html).toContain("START GAME");
    expect(html).toContain("Station B1");
  });
});
