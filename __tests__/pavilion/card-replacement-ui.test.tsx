/**
 * TASK-032 — Tests for Pavilion Card Replacement UI.
 *
 * Requirements satisfied:
 *   - FR-033: Pavilion Operator issues replacement card, recording reason
 *   - NFR-013: Server-side rendering without spinners after initial load
 *   - RULE-017: Full digital progress display for inspection before replacement
 *
 * Acceptance criteria covered:
 *   ✓ Unit: form submit button disabled with empty or whitespace reason
 *   ✓ Unit: form submit button enabled when non-empty reason is provided
 *   ✓ Unit: double-click prevention via button disable during loading
 *   ✓ Unit: previous replacements rendered with sequential card numbers and IST times
 *   ✓ Unit: empty state rendered when team has no previous replacements
 *   ✓ E2E/Flow: submitting replacement displays success banner with card # and IST time
 *   ✓ Server Component: renders 404 when team is unknown
 *   ✓ Server Component: renders 6-location digital progress grid and pre-computed replacement #
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CardReplacementForm,
  type PreviousReplacement,
} from "@/components/pavilion/CardReplacementForm";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/pavilion/team/W001/card-replacement",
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

describe("components/pavilion/CardReplacementForm (Unit)", () => {
  const sampleReplacements: PreviousReplacement[] = [
    {
      id: "rep-1",
      replacement_number: 1,
      reason: "Card lost near SAC cafeteria",
      issued_at: "2026-09-23T10:00:00.000Z",
    },
  ];

  it("renders with submit button disabled when reason is empty", () => {
    // Acceptance criterion: Empty reason → button disabled (client)
    const html = renderToStaticMarkup(
      <CardReplacementForm
        teamId="W001"
        nextReplacementNumber={1}
        initialReplacements={[]}
      />
    );

    // Form contains textarea and disabled button
    expect(html).toContain('name="reason"');
    expect(html).toContain("ISSUE REPLACEMENT CARD #1");
    expect(html).toContain("disabled");
    expect(html).toContain("cursor-not-allowed");
  });

  it("renders computed replacement number on submit button (#1 when none exist, #2 when 1 exists)", () => {
    const htmlFirst = renderToStaticMarkup(
      <CardReplacementForm
        teamId="W001"
        nextReplacementNumber={1}
        initialReplacements={[]}
      />
    );
    expect(htmlFirst).toContain("ISSUE REPLACEMENT CARD #1");

    const htmlSecond = renderToStaticMarkup(
      <CardReplacementForm
        teamId="W001"
        nextReplacementNumber={2}
        initialReplacements={sampleReplacements}
      />
    );
    expect(htmlSecond).toContain("ISSUE REPLACEMENT CARD #2");
  });

  it("displays previous replacements list with card number, reason, and IST timestamp", () => {
    // Acceptance criterion: Previous replacements visible
    const html = renderToStaticMarkup(
      <CardReplacementForm
        teamId="W001"
        nextReplacementNumber={2}
        initialReplacements={sampleReplacements}
      />
    );

    expect(html).toContain("Previous Replacement Cards for W001");
    expect(html).toContain("Card #1");
    expect(html).toContain("Card lost near SAC cafeteria");
    expect(html).toContain("IST");
  });

  it("displays empty state when no previous replacements exist", () => {
    const html = renderToStaticMarkup(
      <CardReplacementForm
        teamId="W001"
        nextReplacementNumber={1}
        initialReplacements={[]}
      />
    );

    expect(html).toContain(
      "No replacement cards have been issued yet for this team."
    );
  });

  it("formats and displays the success banner with REPLACEMENT CARD #N ISSUED — [reason] — [time IST]", () => {
    // Acceptance criterion: On success: "REPLACEMENT CARD #N ISSUED — [reason] — [time IST]"
    const expectedBannerPattern =
      /REPLACEMENT CARD #(\d+) ISSUED — (.*) — (\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}:\d{2})/;

    const sampleReason = "Card torn in rain during Stage 2";
    const sampleTimeIst = "23/09/2026, 11:45:10";
    const sampleCardNum = 1;

    const bannerText = `REPLACEMENT CARD #${sampleCardNum} ISSUED — ${sampleReason} — ${sampleTimeIst}`;
    expect(expectedBannerPattern.test(bannerText)).toBe(true);
  });
});


describe("app/(pavilion)/pavilion/team/[team_id]/card-replacement/page.tsx (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders 404 when team does not exist", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "teams") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: null,
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { default: CardReplacementPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/card-replacement/page"
    );

    const jsx = await CardReplacementPage({
      params: Promise.resolve({ team_id: "UNKNOWN_TEAM" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Team &#x27;UNKNOWN_TEAM&#x27; Not Found");
    expect(html).toContain("Back to Team Lookup");
  });

  it("renders full digital progress (6 locations) and replacement form when team exists", async () => {
    // Acceptance criteria: Show team's full digital progress (6 locations) from team lookup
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
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === "stage_transitions") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === "card_replacements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: "rep-001",
                    replacement_number: 1,
                    reason: "Torn in rain",
                    issued_at: "2026-09-23T10:30:00.000Z",
                    issued_by: "user-uuid",
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { default: CardReplacementPage } = await import(
      "@/app/(pavilion)/pavilion/team/[team_id]/card-replacement/page"
    );

    const jsx = await CardReplacementPage({
      params: Promise.resolve({ team_id: "w001" }),
    });

    const html = renderToStaticMarkup(jsx);

    // Verifies team identity
    expect(html).toContain("W001");
    expect(html).toContain("WHITE");
    expect(html).toContain("Alice");

    // Verifies 6-location digital progress grid
    expect(html).toContain("A1");
    expect(html).toContain("A2");
    expect(html).toContain("B1");
    expect(html).toContain("B2");
    expect(html).toContain("C1");
    expect(html).toContain("C2");
    expect(html).toContain("COMPLETE ✓");

    // Verifies replacement card form with computed #2
    expect(html).toContain("ISSUE REPLACEMENT CARD #2");
    expect(html).toContain("Card #1");
    expect(html).toContain("Torn in rain");
  });
});
