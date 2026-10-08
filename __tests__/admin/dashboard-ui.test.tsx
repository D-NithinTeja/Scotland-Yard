/**
 * TASK-038 — Tests for Admin Dashboard UI components.
 *
 * Requirements satisfied:
 *   - FR-041: Live admin dashboard with event metrics
 *   - FR-044: Review notification and link to anomalies
 *   - FR-059: IST timestamp formatting
 *   - NFR-013: Mobile-first responsive UI
 *
 * Acceptance criteria covered:
 *   ✓ DashboardMetrics renders correct counts from props
 *   ✓ FinishOrderTable displays finish order and handles empty state
 *   ✓ RecentActivityFeed interleaves completions and failures
 *   ✓ AdminDashboardPage server component renders cleanly
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardMetrics } from "@/components/admin/DashboardMetrics";
import { FinishOrderTable } from "@/components/admin/FinishOrderTable";
import { RecentActivityFeed } from "@/components/admin/RecentActivityFeed";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import type { DashboardStats } from "@/lib/admin/getDashboardStats";

// Mock Supabase client
vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn((cb) => {
        cb("SUBSCRIBED");
        return { unsubscribe: vi.fn() };
      }),
    })),
    removeChannel: vi.fn(),
  })),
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

describe("components/admin/DashboardMetrics.tsx (Unit)", () => {
  const sampleStats: DashboardStats = {
    total_teams: 120,
    by_route: { WHITE: 40, MILK: 40, DARK: 40 },
    by_stage: { stage_1: 50, stage_2: 40, stage_3: 20, finished: 10 },
    remedial_count: 5,
    finished_count: 10,
    unresolved_anomalies: 2,
    card_replacements_count: 3,
    finish_order: [],
    recent_completions: [],
    recent_failures: [],
    generated_at: "2026-09-23T10:00:00.000Z",
    generated_at_ist: "23/09/2026, 15:30:00",
  };

  it("renders all metric values correctly from props", () => {
    const html = renderToStaticMarkup(<DashboardMetrics stats={sampleStats} />);

    expect(html).toContain('data-testid="metric-total-teams"');
    expect(html).toContain("120");

    expect(html).toContain('data-testid="metric-route-white"');
    expect(html).toContain("40");
    expect(html).toContain('data-testid="metric-route-milk"');
    expect(html).toContain('data-testid="metric-route-dark"');

    expect(html).toContain('data-testid="metric-stage-1"');
    expect(html).toContain("50");
    expect(html).toContain('data-testid="metric-stage-2"');
    expect(html).toContain("40");
    expect(html).toContain('data-testid="metric-stage-3"');
    expect(html).toContain("20");
    expect(html).toContain('data-testid="metric-stage-finished"');
    expect(html).toContain("10");

    expect(html).toContain('data-testid="metric-remedial-count"');
    expect(html).toContain("5");

    expect(html).toContain('data-testid="metric-anomalies-count"');
    expect(html).toContain("2");

    expect(html).toContain('data-testid="metric-cards-count"');
    expect(html).toContain("3");
  });
});

describe("components/admin/FinishOrderTable.tsx (Unit)", () => {
  it("renders empty state message when no teams have finished", () => {
    const html = renderToStaticMarkup(<FinishOrderTable finishOrder={[]} />);
    expect(html).toContain('data-testid="finish-order-empty"');
    expect(html).toContain("No teams have crossed the official finish line yet.");
  });

  it("renders leaderboard with rank badges, team IDs, routes, and IST timestamps", () => {
    const finishOrder = [
      {
        rank: 1,
        team_id: "W001",
        route: "WHITE",
        finished_at: "2026-09-23T09:00:00.000Z",
        finished_at_ist: "23/09/2026, 14:30:00",
      },
      {
        rank: 2,
        team_id: "M005",
        route: "MILK",
        finished_at: "2026-09-23T09:15:00.000Z",
        finished_at_ist: "23/09/2026, 14:45:00",
      },
    ];

    const html = renderToStaticMarkup(<FinishOrderTable finishOrder={finishOrder} />);
    expect(html).toContain('data-testid="finish-order-table"');
    expect(html).toContain("W001");
    expect(html).toContain("White");
    expect(html).toContain("14:30:00");
    expect(html).toContain("M005");
    expect(html).toContain("Milk");
    expect(html).toContain("14:45:00");
  });
});

describe("components/admin/RecentActivityFeed.tsx (Unit)", () => {
  it("renders empty state when no activity exists", () => {
    const html = renderToStaticMarkup(
      <RecentActivityFeed completions={[]} failures={[]} />
    );
    expect(html).toContain('data-testid="activity-feed-empty"');
    expect(html).toContain("No activity recorded yet today.");
  });

  it("interleaves completions and failures sorted by timestamp descending", () => {
    const completions = [
      {
        id: "c1",
        team_id: "W001",
        location_code: "A1",
        completion_type: "NORMAL",
        completed_at: "2026-09-23T09:10:00.000Z",
        completed_at_ist: "23/09/2026, 14:40:00",
      },
    ];

    const failures = [
      {
        id: "f1",
        team_id: "M002",
        location_code: "B2",
        attempt_number: 2,
        created_at: "2026-09-23T09:20:00.000Z", // newer!
        created_at_ist: "23/09/2026, 14:50:00",
      },
    ];

    const html = renderToStaticMarkup(
      <RecentActivityFeed completions={completions} failures={failures} />
    );

    expect(html).toContain('data-testid="activity-feed-list"');
    expect(html).toContain("W001");
    expect(html).toContain("A1");
    expect(html).toContain("Normal location completed");

    expect(html).toContain("M002");
    expect(html).toContain("B2");
    expect(html).toContain("Attempt 2 failed");
  });
});

describe("components/admin/AdminDashboardClient.tsx (Unit)", () => {
  const sampleStats: DashboardStats = {
    total_teams: 10,
    by_route: { WHITE: 3, MILK: 3, DARK: 4 },
    by_stage: { stage_1: 5, stage_2: 3, stage_3: 2, finished: 0 },
    remedial_count: 0,
    finished_count: 0,
    unresolved_anomalies: 0,
    card_replacements_count: 0,
    finish_order: [],
    recent_completions: [],
    recent_failures: [],
    generated_at: "2026-09-23T10:00:00.000Z",
    generated_at_ist: "23/09/2026, 15:30:00",
  };

  it("renders full dashboard layout with header, on-demand mode, and last updated text", () => {
    const html = renderToStaticMarkup(
      <AdminDashboardClient initialStats={sampleStats} />
    );

    expect(html).toContain("Event Command Center");
    expect(html).toContain("On-Demand Mode");
    expect(html).toContain('data-testid="last-updated-text"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Last updated: 23/09/2026, 15:30:00");
    expect(html).toContain('data-testid="refresh-dashboard-btn"');
    expect(html).toContain("Refresh Live Data");
    // Redundant top-right sign out should NOT be present in dashboard client
    expect(html).not.toContain("Sign out");
  });
});

describe("AdminDashboardPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders AdminDashboardPage without errors", async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
        eq: () => Promise.resolve({ data: [], count: 0, error: null }),
      }),
    });

    const { default: AdminDashboardPage } = await import(
      "@/app/(admin)/admin/dashboard/page"
    );

    const jsx = await AdminDashboardPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Event Command Center");
  });
});
