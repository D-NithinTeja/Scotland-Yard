/**
 * TASK-037 — Tests for Admin Dashboard Data API & getDashboardStats.
 *
 * Requirements satisfied:
 *   - FR-041: Aggregated event metrics
 *   - FR-002: Super admin access control
 *   - FR-059: IST timestamp formatting
 *   - NFR-002: Efficient parallel aggregation
 *
 * Acceptance criteria covered:
 *   ✓ Known dataset produces correct aggregate counts
 *   ✓ Finish order is sorted by finished_at ASC (earliest first)
 *   ✓ IST timestamps generated
 *   ✓ Non-admin → 403
 *   ✓ Unauthenticated → 401
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { getDashboardStats } from "@/lib/admin/getDashboardStats";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock admin client
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    from: mockFrom,
  })),
}));

describe("lib/admin/getDashboardStats.ts (Unit)", () => {
  it("computes accurate aggregates from known database response", async () => {
    const mockTeams = [
      { team_id: "W001", route: "WHITE", current_stage: 1, finished_at: null },
      { team_id: "W002", route: "WHITE", current_stage: 2, finished_at: null },
      { team_id: "M001", route: "MILK", current_stage: 3, finished_at: null },
      { team_id: "D001", route: "DARK", current_stage: 3, finished_at: "2026-09-23T10:00:00.000Z" },
      { team_id: "D002", route: "DARK", current_stage: 3, finished_at: "2026-09-23T09:30:00.000Z" },
    ];

    const mockRemedials = [
      { team_id: "W001" },
      { team_id: "W001" }, // Duplicate team_id in remedials -> should count as 1 distinct team
      { team_id: "M001" },
    ];

    const mockCompletions = [
      {
        id: "comp-1",
        team_id: "W001",
        location_code: "A1",
        completion_type: "NORMAL",
        completed_at: "2026-09-23T08:00:00.000Z",
      },
    ];

    const mockFailures = [
      {
        id: "fail-1",
        team_id: "W002",
        location_code: "B1",
        attempt_number: 3,
        created_at: "2026-09-23T08:30:00.000Z",
      },
    ];

    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "teams") {
          return {
            select: () => ({
              order: () => Promise.resolve({ data: mockTeams, error: null }),
            }),
          };
        }
        if (table === "remedial_assignments") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: mockRemedials, error: null }),
            }),
          };
        }
        if (table === "anomaly_flags") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ count: 2, data: null, error: null }),
            }),
          };
        }
        if (table === "card_replacements") {
          return {
            select: () => Promise.resolve({ count: 1, data: null, error: null }),
          };
        }
        if (table === "location_completions") {
          return {
            select: () => ({
              order: () => ({
                limit: () => Promise.resolve({ data: mockCompletions, error: null }),
              }),
            }),
          };
        }
        if (table === "game_attempts") {
          return {
            select: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => Promise.resolve({ data: mockFailures, error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    };

    const stats = await getDashboardStats(mockSupabase);

    // Verify totals
    expect(stats.total_teams).toBe(5);

    // Verify route breakdown
    expect(stats.by_route.WHITE).toBe(2);
    expect(stats.by_route.MILK).toBe(1);
    expect(stats.by_route.DARK).toBe(2);

    // Verify stage breakdown
    expect(stats.by_stage.stage_1).toBe(1);
    expect(stats.by_stage.stage_2).toBe(1);
    expect(stats.by_stage.stage_3).toBe(1);
    expect(stats.by_stage.finished).toBe(2);

    expect(stats.finished_count).toBe(2);
    expect(stats.remedial_count).toBe(2); // W001 and M001
    expect(stats.unresolved_anomalies).toBe(2);
    expect(stats.card_replacements_count).toBe(1);

    // Verify leaderboard / finish order: D002 (09:30 UTC) was earlier than D001 (10:00 UTC)
    expect(stats.finish_order).toHaveLength(2);
    expect(stats.finish_order[0].rank).toBe(1);
    expect(stats.finish_order[0].team_id).toBe("D002");
    expect(stats.finish_order[0].finished_at_ist).toBeDefined();

    expect(stats.finish_order[1].rank).toBe(2);
    expect(stats.finish_order[1].team_id).toBe("D001");

    // Verify recent activity
    expect(stats.recent_completions).toHaveLength(1);
    expect(stats.recent_completions[0].team_id).toBe("W001");
    expect(stats.recent_completions[0].completed_at_ist).toBeDefined();

    expect(stats.recent_failures).toHaveLength(1);
    expect(stats.recent_failures[0].team_id).toBe("W002");
    expect(stats.recent_failures[0].created_at_ist).toBeDefined();
  });
});

describe("GET /api/admin/dashboard (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    const { GET } = await import("@/app/api/admin/dashboard/route");
    const req = new NextRequest("http://localhost:3000/api/admin/dashboard");
    const res = await GET(req);

    expect(res.status).toBe(401);
  });

  it("returns 403 when user is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "pavilion-user-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "pavilion_operator" },
              error: null,
            }),
        }),
      }),
    });

    const { GET } = await import("@/app/api/admin/dashboard/route");
    const req = new NextRequest("http://localhost:3000/api/admin/dashboard");
    const res = await GET(req);

    expect(res.status).toBe(403);
  });

  it("returns 200 with dashboard statistics when authorized as super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "super_admin" },
              error: null,
            }),
        }),
      }),
    });

    // Mock tables queried by getDashboardStats:
    // 1. teams
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () => Promise.resolve({ data: [], error: null }),
      }),
    });
    // 2. remedials
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => Promise.resolve({ data: [], error: null }),
      }),
    });
    // 3. anomalies
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => Promise.resolve({ count: 0, data: [], error: null }),
      }),
    });
    // 4. cards
    mockFrom.mockReturnValueOnce({
      select: () => Promise.resolve({ count: 0, data: [], error: null }),
    });
    // 5. completions
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () => ({
          limit: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    });
    // 6. failures
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      }),
    });

    const { GET } = await import("@/app/api/admin/dashboard/route");
    const req = new NextRequest("http://localhost:3000/api/admin/dashboard");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.total_teams).toBe(0);
    expect(json.by_route).toBeDefined();
    expect(json.by_stage).toBeDefined();
    expect(json.finish_order).toEqual([]);
  });
});
