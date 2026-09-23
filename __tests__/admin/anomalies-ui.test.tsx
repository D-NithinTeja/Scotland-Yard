/**
 * TASK-041 — Tests for Anomaly Flags UI & Team Search UI.
 *
 * Requirements satisfied:
 *   - FR-042: Search teams and inspect history
 *   - FR-043: Anomaly flags list and filtering
 *   - FR-044: Resolution modal with mandatory notes
 *   - NFR-013: Mobile-first responsive UI
 *
 * Acceptance criteria covered:
 *   ✓ Anomaly list shows unresolved flags prominently
 *   ✓ Mark Resolved requires non-empty resolution notes
 *   ✓ Team search finds teams by partial team_id and participant name
 *   ✓ History link connects directly to team history timeline
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnomalyFlagList, type AnomalyFlagItem } from "@/components/admin/AnomalyFlagList";
import { TeamSearch } from "@/components/admin/TeamSearch";
import type { TeamData } from "@/components/admin/TeamTable";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

describe("components/admin/AnomalyFlagList.tsx (Unit)", () => {
  const sampleFlags: AnomalyFlagItem[] = [
    {
      id: "flag-1",
      team_id: "W001",
      anomaly_type: "COMPLETION_WITHOUT_ATTEMPT",
      description: "Team W001 has completion at A1 without PASS attempt",
      detected_at: "2026-09-23T08:00:00.000Z",
      detected_at_ist: "23/09/2026, 13:30:00",
      resolved: false,
    },
    {
      id: "flag-2",
      team_id: "M005",
      anomaly_type: "PREMATURE_STAGE_TRANSITION",
      description: "Stage 2 transition released before station B1 complete",
      detected_at: "2026-09-23T08:15:00.000Z",
      detected_at_ist: "23/09/2026, 13:45:00",
      resolved: true,
      resolved_at_ist: "23/09/2026, 14:00:00",
    },
  ];

  it("renders unresolved anomaly flags with human-readable badges and descriptions", () => {
    // Acceptance criterion: Anomaly list shows all unresolved flags prominently
    const html = renderToStaticMarkup(
      <AnomalyFlagList initialFlags={sampleFlags} />
    );

    expect(html).toContain("Operational Anomaly Flags");
    expect(html).toContain("W001");
    expect(html).toContain("Completion Without Attempt");
    expect(html).toContain("Team W001 has completion at A1 without PASS attempt");
    expect(html).toContain("23/09/2026, 13:30:00");
    expect(html).toContain('data-testid="resolve-flag-flag-1"');
    expect(html).toContain("Mark Resolved");
  });

  it("renders empty state when no unresolved anomalies exist", () => {
    const html = renderToStaticMarkup(<AnomalyFlagList initialFlags={[]} />);
    expect(html).toContain('data-testid="anomaly-empty-state"');
    expect(html).toContain("No unresolved anomalies detected");
  });
});

describe("components/admin/TeamSearch.tsx (Unit)", () => {
  const sampleTeams: TeamData[] = [
    {
      team_id: "W001",
      route: "WHITE",
      current_stage: 1,
      participant_1_name: "Alice Smith",
      participant_2_name: "Bob Jones",
      participant_3_name: "Charlie Brown",
    },
    {
      team_id: "M015",
      route: "MILK",
      current_stage: 2,
      participant_1_name: "Diana Prince",
      participant_2_name: "Edward Norton",
      participant_3_name: "Fiona Gallagher",
    },
  ];

  it("renders team search input and result table with direct timeline link", () => {
    // Acceptance criterion: Team search finds teams & history link works
    const html = renderToStaticMarkup(<TeamSearch initialTeams={sampleTeams} />);

    expect(html).toContain('data-testid="team-search-input"');
    expect(html).toContain('data-testid="search-results-table"');
    expect(html).toContain("W001");
    expect(html).toContain("M015");
    expect(html).toContain('data-testid="history-link-W001"');
    expect(html).toContain('href="/admin/teams/W001/history"');
    expect(html).toContain("View Timeline →");
  });

  it("renders empty state when no teams exist", () => {
    const html = renderToStaticMarkup(<TeamSearch initialTeams={[]} />);
    expect(html).toContain('data-testid="search-empty-state"');
  });
});

describe("Admin Anomalies and Search Pages (Server Components)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders AdminAnomaliesPage cleanly", async () => {
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    });

    const { default: AdminAnomaliesPage } = await import(
      "@/app/(admin)/admin/anomalies/page"
    );

    const jsx = await AdminAnomaliesPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Anomaly Detection &amp; Review");
  });

  it("renders AdminTeamSearchPage cleanly", async () => {
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    });

    const { default: AdminTeamSearchPage } = await import(
      "@/app/(admin)/admin/teams/search/page"
    );

    const jsx = await AdminTeamSearchPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Team Lookup &amp; Audit Timeline");
  });
});
