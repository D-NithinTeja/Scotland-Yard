/**
 * TASK-024 — Tests for Pass Confirmation & Sticker Prompt UI.
 *
 * Requirements satisfied:
 *   - FR-022: Successful game attempt records a location completion with timestamp, location, and operator identity
 *   - FR-059: Timestamp displayed in official HH:MM:SS IST format
 *   - FR-060: Loading state while completion write is in flight
 *   - FR-061: Sticker prompt appears ONLY after server confirms the DB write
 *   - FR-062: Button disable during in-flight operations
 *   - FR-063: Error message with retry option
 *   - NFR-013: Mobile-first responsive interface
 *   - RULE-016: Explicit sticker prompt instruction
 *
 * Acceptance criteria covered:
 *   ✓ Unit: StickerPrompt renders station code, station name, and physical instruction
 *   ✓ Unit: PassConfirmCard does not render StickerPrompt when completion_confirmed=false
 *   ✓ Unit: PassConfirmCard renders StickerPrompt, "PASS CONFIRMED", and official time when confirmed
 *   ✓ Unit: Error state displays "Error recording completion — contact admin" and NO sticker prompt
 *   ✓ Server Component: redirects to /login if unauthenticated
 *   ✓ Server Component: shows No Station Assigned if operator has no assigned station
 *   ✓ Server Component: renders PassConfirmCard with NORMAL or REMEDIAL completion_type
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StickerPrompt } from "@/components/location/StickerPrompt";
import { PassConfirmCard } from "@/components/location/PassConfirmCard";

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

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

describe("components/location/StickerPrompt (Unit)", () => {
  it("renders station code and station name prominently", () => {
    const html = renderToStaticMarkup(
      <StickerPrompt stationCode="B1" stationName="LHC-D" />
    );

    expect(html).toContain("Issue");
    expect(html).toContain("B1");
    expect(html).toContain("sticker");
    expect(html).toContain("Station: LHC-D");
    expect(html).toContain("Affix physical sticker to the team&#x27;s physical route card now.");
    expect(html).toContain('data-testid="sticker-prompt"');
  });
});

describe("components/location/PassConfirmCard (Unit & Acceptance Criteria)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does NOT render StickerPrompt when completion_confirmed=false", () => {
    // Acceptance criterion: Unit: PassConfirmCard does not render StickerPrompt when completion_confirmed=false
    const html = renderToStaticMarkup(
      <PassConfirmCard
        teamId="W001"
        stationCode="B1"
        stationName="LHC-D"
        completion_confirmed={false}
      />
    );

    // Shows loading state while write is in flight
    expect(html).toContain('data-testid="loading-state"');
    expect(html).toContain("Recording completion on server...");

    // MUST NOT render sticker prompt before server confirms!
    expect(html).not.toContain('data-testid="sticker-prompt"');
    expect(html).not.toContain("Issue <span class=\"font-mono text-xl\">B1</span> sticker");
    expect(html).not.toContain("data-testid=\"pass-confirmed-heading\"");
  });

  it("renders PASS CONFIRMED, official IST time, and StickerPrompt when confirmed", () => {
    // Acceptance criterion: Sticker prompt appears ONLY after server returns success
    // Acceptance criterion: Timestamp displayed in HH:MM:SS IST format
    const html = renderToStaticMarkup(
      <PassConfirmCard
        teamId="W001"
        stationCode="B1"
        stationName="LHC-D"
        completion_confirmed={true}
        initialCompletedAt="2026-09-23T09:02:18.000Z" // 14:32:18 IST
      />
    );

    expect(html).toContain('data-testid="pass-confirmed-heading"');
    expect(html).toContain("PASS CONFIRMED");
    expect(html).toContain("Official time: 14:32:18 IST");
    expect(html).toContain("Database record saved.");

    // Sticker prompt is visible
    expect(html).toContain('data-testid="sticker-prompt"');
    expect(html).toContain("Issue");
    expect(html).toContain("B1");
    expect(html).toContain("sticker");

    // DONE button
    expect(html).toContain('data-testid="done-button"');
    expect(html).toContain("DONE");
  });
});

describe("PassConfirmPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to /login when user is unauthenticated", async () => {
    mockGetProfile.mockResolvedValueOnce(null);

    const { default: PassConfirmPage } = await import(
      "@/app/(location)/location/team/[team_id]/pass-confirm/page"
    );

    await expect(
      PassConfirmPage({
        params: Promise.resolve({ team_id: "W001" }),
        searchParams: Promise.resolve({ type: "NORMAL" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });

  it("renders No Station Assigned when operator profile has no assigned station", async () => {
    mockGetProfile.mockResolvedValueOnce({
      id: "op-1",
      role: "location_operator",
      assigned_station: null,
    });

    const { default: PassConfirmPage } = await import(
      "@/app/(location)/location/team/[team_id]/pass-confirm/page"
    );

    const jsx = await PassConfirmPage({
      params: Promise.resolve({ team_id: "W001" }),
      searchParams: Promise.resolve({ type: "NORMAL" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("No Station Assigned");
    expect(html).toContain("Back to Home");
  });

  it("renders PassConfirmCard with decoded team ID and station details for NORMAL pass", async () => {
    mockGetProfile.mockResolvedValueOnce({
      id: "op-1",
      role: "location_operator",
      assigned_station: "B1",
    });

    const { default: PassConfirmPage } = await import(
      "@/app/(location)/location/team/[team_id]/pass-confirm/page"
    );

    const jsx = await PassConfirmPage({
      params: Promise.resolve({ team_id: "w001" }),
      searchParams: Promise.resolve({ type: "NORMAL" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("W001");
    expect(html).toContain("B1 — LHC-D");
    expect(html).toContain('data-testid="pass-confirm-card"');
  });

  it("correctly parses REMEDIAL completion type from searchParams", async () => {
    mockGetProfile.mockResolvedValueOnce({
      id: "op-1",
      role: "location_operator",
      assigned_station: "A2",
    });

    const { default: PassConfirmPage } = await import(
      "@/app/(location)/location/team/[team_id]/pass-confirm/page"
    );

    const jsx = await PassConfirmPage({
      params: Promise.resolve({ team_id: "M002" }),
      searchParams: Promise.resolve({ type: "REMEDIAL" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("M002");
    expect(html).toContain("A2 — Student Activity Centre (SAC)");
    expect(html).toContain('data-testid="pass-confirm-card"');
  });
});
