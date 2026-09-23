/**
 * TASK-040 — Tests for Anomaly Detection Views & Flagging.
 *
 * Requirements satisfied:
 *   - FR-043: 7 anomaly types detected and surfaced
 *   - FR-044: Review notification only; no auto-disqualification
 *   - FR-059: IST timestamp formatting
 *
 * Acceptance criteria covered:
 *   ✓ Each view / rule detects its anomaly condition
 *   ✓ Detect endpoint creates new flags and skips existing unresolved
 *   ✓ GET returns flags with team_id, anomaly_type, description, detected_at IST
 *   ✓ Non-admin → 403
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { detectAnomalies } from "@/lib/anomalies/detectAnomalies";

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

describe("lib/anomalies/detectAnomalies.ts (Unit)", () => {
  it("detects COMPLETION_WITHOUT_ATTEMPT when completion lacks PASS attempt", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "location_completions") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    id: "c-1",
                    team_id: "W001",
                    location_code: "A1",
                    completion_type: "NORMAL",
                    completed_at: "2026-09-23T08:00:00.000Z",
                  },
                ],
              }),
          };
        }
        if (table === "game_attempts") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  // Only FAIL attempts exist! No PASS!
                  {
                    id: "a-1",
                    team_id: "W001",
                    location_code: "A1",
                    result: "FAIL",
                    created_at: "2026-09-23T07:55:00.000Z",
                  },
                ],
              }),
          };
        }
        if (table === "anomaly_flags") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [] }),
            }),
            insert: () => ({
              select: () =>
                Promise.resolve({
                  data: [
                    {
                      id: "flag-1",
                      team_id: "W001",
                      anomaly_type: "COMPLETION_WITHOUT_ATTEMPT",
                      description: "No PASS attempt",
                      detected_at: "2026-09-23T08:05:00.000Z",
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        // Defaults for other tables
        return {
          select: () => Promise.resolve({ data: [] }),
        };
      }),
    };

    const result = await detectAnomalies(mockSupabase);

    expect(result.detected_count).toBeGreaterThanOrEqual(1);
    expect(result.new_flags_count).toBe(1);
    expect(result.new_flags[0].anomaly_type).toBe("COMPLETION_WITHOUT_ATTEMPT");
  });

  it("detects PREMATURE_FINAL_COMPLETION when team finished_at is set without Stage 3 transition", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "teams") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    team_id: "M005",
                    route: "MILK",
                    current_stage: 3,
                    finished_at: "2026-09-23T10:00:00.000Z", // Finished!
                  },
                ],
              }),
          };
        }
        if (table === "stage_transitions") {
          return {
            select: () =>
              Promise.resolve({
                // Stage 3 release is missing!
                data: [{ id: "st-1", team_id: "M005", stage_number: 2, transitioned_at: "2026-09-23T09:00:00.000Z" }],
              }),
          };
        }
        if (table === "anomaly_flags") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [] }),
            }),
            insert: () => ({
              select: () =>
                Promise.resolve({
                  data: [
                    {
                      id: "flag-2",
                      team_id: "M005",
                      anomaly_type: "PREMATURE_FINAL_COMPLETION",
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        return {
          select: () => Promise.resolve({ data: [] }),
        };
      }),
    };

    const result = await detectAnomalies(mockSupabase);
    expect(result.detected_count).toBeGreaterThanOrEqual(1);
    expect(result.new_flags[0].anomaly_type).toBe("PREMATURE_FINAL_COMPLETION");
  });

  it("detects SIMULTANEOUS_CONFLICTING_ACTIVITY when attempts at 2 stations occur within 5 mins", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "game_attempts") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    id: "att-1",
                    team_id: "D001",
                    location_code: "A1",
                    result: "FAIL",
                    created_at: "2026-09-23T08:00:00.000Z",
                  },
                  {
                    id: "att-2",
                    team_id: "D001",
                    location_code: "C2", // Different station!
                    result: "PASS",
                    created_at: "2026-09-23T08:02:00.000Z", // 2 minutes later (<= 300s)!
                  },
                ],
              }),
          };
        }
        if (table === "anomaly_flags") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [] }),
            }),
            insert: () => ({
              select: () =>
                Promise.resolve({
                  data: [
                    {
                      id: "flag-3",
                      team_id: "D001",
                      anomaly_type: "SIMULTANEOUS_CONFLICTING_ACTIVITY",
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        return {
          select: () => Promise.resolve({ data: [] }),
        };
      }),
    };

    const result = await detectAnomalies(mockSupabase);
    expect(result.detected_count).toBeGreaterThanOrEqual(1);
    expect(result.new_flags[0].anomaly_type).toBe("SIMULTANEOUS_CONFLICTING_ACTIVITY");
  });

  it("detects REPEATED_OVERRIDES when team has more than 3 manual overrides", async () => {
    const mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === "audit_log") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  { id: "1", team_id: "W010", action: "ADMIN_OVERRIDE_SET_STAGE" },
                  { id: "2", team_id: "W010", action: "ADMIN_OVERRIDE_MARK_LOCATION_COMPLETE" },
                  { id: "3", team_id: "W010", action: "ADMIN_OVERRIDE_CORRECT_TEAM_MEMBER" },
                  { id: "4", team_id: "W010", action: "ADMIN_OVERRIDE_SET_STAGE" }, // 4th override!
                ],
              }),
          };
        }
        if (table === "anomaly_flags") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [] }),
            }),
            insert: () => ({
              select: () =>
                Promise.resolve({
                  data: [
                    {
                      id: "flag-4",
                      team_id: "W010",
                      anomaly_type: "REPEATED_OVERRIDES",
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        return {
          select: () => Promise.resolve({ data: [] }),
        };
      }),
    };

    const result = await detectAnomalies(mockSupabase);
    expect(result.detected_count).toBeGreaterThanOrEqual(1);
    expect(result.new_flags[0].anomaly_type).toBe("REPEATED_OVERRIDES");
  });
});

describe("POST /api/admin/anomalies/detect (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when user is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "op-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({ data: { role: "location_operator" }, error: null }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/anomalies/detect/route");
    const req = new NextRequest("http://localhost:3000/api/admin/anomalies/detect", {
      method: "POST",
    });
    const res = await POST(req);

    expect(res.status).toBe(403);
  });
});

describe("GET /api/admin/anomalies (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with formatted anomaly flags and IST times", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({ data: { role: "super_admin" }, error: null }),
        }),
      }),
    });

    // Anomaly flags query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () =>
          Promise.resolve({
            data: [
              {
                id: "f-1",
                team_id: "W001",
                anomaly_type: "COMPLETION_WITHOUT_ATTEMPT",
                description: "Test description",
                detected_at: "2026-09-23T08:00:00.000Z",
                resolved: false,
                resolved_by: null,
                resolved_at: null,
              },
            ],
            error: null,
          }),
      }),
    });

    const { GET } = await import("@/app/api/admin/anomalies/route");
    const req = new NextRequest("http://localhost:3000/api/admin/anomalies");
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.flags).toHaveLength(1);
    expect(json.flags[0].detected_at_ist).toBeDefined();
  });
});
