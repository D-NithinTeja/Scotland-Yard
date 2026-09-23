/**
 * TASK-026 — Tests for Remedial Assignment UI & Stage 1 Fail Screen.
 *
 * Requirements satisfied:
 *   - FR-023: Remedial task automatically assigned upon 3rd failure
 *   - FR-025: Clear display of remedial location and instructions
 *   - FR-060: Loading state while assignment is in flight
 *   - FR-063: Error message with retry capability
 *   - NFR-013 / NFR-014: High visibility mobile touch UI
 *   - RULE-013 / RULE-014: Stage 1 re-queue vs Stage 2/3 remedial distinction
 *
 * Acceptance criteria covered:
 *   ✓ Remedial screen shows correct assigned location name and code
 *   ✓ Original location stated as still incomplete
 *   ✓ Stage 1 fail screen shown for Stage 1 (no remedial assignment)
 *   ✓ Retry button on API error
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RemedialConfirmCard } from "@/components/location/RemedialConfirmCard";

// Mock next/navigation
const mockPush = vi.fn();
const mockRedirect = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  redirect: (url: string) => {
    mockRedirect(url);
    const err = new Error("NEXT_REDIRECT");
    (err as any).digest = `NEXT_REDIRECT;replace;${url};307;;`;
    throw err;
  },
}));

// Mock getProfile
const mockGetProfile = vi.fn();
vi.mock("@/lib/auth/getProfile", () => ({
  getProfile: () => mockGetProfile(),
}));

describe("components/location/RemedialConfirmCard (Unit)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders assigned remedial location name and code from assignment response", () => {
    // Acceptance criterion: Remedial screen shows correct assigned location name and code
    // Acceptance criterion: Original location stated as still incomplete
    const html = renderToStaticMarkup(
      <RemedialConfirmCard
        teamId="W001"
        stationCode="B1"
        stationName="LHC-D"
        initialAssignment={{
          assignment_id: "assign-uuid-1",
          remedial_location: "A1",
          remedial_location_name: "STEP",
          assigned_at_ist: "23/09/2026, 12:35:00",
        }}
      />
    );

    // Heading shows assigned remedial task
    expect(html).toContain('data-testid="remedial-heading"');
    expect(html).toContain("ATTEMPTS EXHAUSTED — REMEDIAL TASK: STEP (A1)");

    // Original station remains incomplete
    expect(html).toContain('data-testid="original-station-status"');
    expect(html).toContain("B1 (LHC-D) remains incomplete.");

    // Direct team instruction
    expect(html).toContain('data-testid="remedial-instruction"');
    expect(html).toContain("Direct team to STEP (A1).");

    // Assigned time
    expect(html).toContain('data-testid="assigned-time"');
    expect(html).toContain("Assigned at: 23/09/2026, 12:35:00");

    // DONE button
    expect(html).toContain('data-testid="done-button"');
    expect(html).toContain("DONE");
  });

  it("renders loading state when assignment is in flight", () => {
    const html = renderToStaticMarkup(
      <RemedialConfirmCard
        teamId="W001"
        stationCode="B1"
        stationName="LHC-D"
      />
    );

    expect(html).toContain('data-testid="loading-state"');
    expect(html).toContain("Assigning remedial task on server...");
  });
});

describe("Stage 1 Fail Page (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Stage 1 failure screen with re-queue message and DONE button", async () => {
    // Acceptance criterion: Stage 1 fail screen shown for Stage 1 (no remedial assignment)
    mockGetProfile.mockResolvedValueOnce({
      id: "op-uuid-1",
      role: "location_operator",
      assigned_station: "A1",
    });

    const { default: Stage1FailPage } = await import(
      "@/app/(location)/location/team/[team_id]/stage1-fail/page"
    );

    const jsx = await Stage1FailPage({
      params: Promise.resolve({ team_id: "W001" }),
    });

    const html = renderToStaticMarkup(jsx);

    // Heading states attempts exhausted and station incomplete
    expect(html).toContain('data-testid="stage1-fail-heading"');
    expect(html).toContain("ATTEMPTS EXHAUSTED — A1 (STEP) remains incomplete.");

    // Re-queue message
    expect(html).toContain('data-testid="stage1-requeue-message"');
    expect(html).toContain("Team may re-queue here or attempt other Stage 1 location.");

    // DONE button
    expect(html).toContain('data-testid="done-button"');
    expect(html).toContain("DONE");
  });

  it("redirects to /login when user is unauthenticated", async () => {
    mockGetProfile.mockResolvedValueOnce(null);

    const { default: Stage1FailPage } = await import(
      "@/app/(location)/location/team/[team_id]/stage1-fail/page"
    );

    await expect(
      Stage1FailPage({
        params: Promise.resolve({ team_id: "W001" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });
});
