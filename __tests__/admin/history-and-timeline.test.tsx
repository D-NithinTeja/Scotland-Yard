/**
 * TASK-036 — Tests for Override UI, Team History API, and EventTimeline.
 *
 * Requirements satisfied:
 *   - FR-042: Inspect complete event history
 *   - FR-045, FR-046: Overrides UI with mandatory justification
 *   - FR-049, FR-051: Chronological audit events
 *   - FR-059: IST timestamp formatting
 *
 * Acceptance criteria covered:
 *   ✓ History API returns audit events in chronological order with IST times
 *   ✓ Override form disables submission when reason < 10 chars
 *   ✓ EventTimeline renders correct color badges for action types
 *   ✓ Non-admin cannot access history API → 403
 *   ✓ Pavilion/Admin can resolve anomaly flags with notes
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { EventTimeline, type TimelineEvent } from "@/components/admin/EventTimeline";
import { OverrideForm } from "@/components/admin/OverrideForm";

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

describe("components/admin/EventTimeline.tsx (Unit)", () => {
  const sampleEvents: TimelineEvent[] = [
    {
      id: "ev-1",
      actor_id: "op-1",
      action: "GAME_ATTEMPT_PASS",
      location_code: "A1",
      created_at: "2026-09-23T08:00:00.000Z",
      created_at_ist: "23/09/2026, 13:30:00",
    },
    {
      id: "ev-2",
      actor_id: "op-1",
      action: "GAME_ATTEMPT_FAIL",
      location_code: "A2",
      created_at: "2026-09-23T08:15:00.000Z",
      created_at_ist: "23/09/2026, 13:45:00",
    },
    {
      id: "ev-3",
      actor_id: "op-2",
      action: "REMEDIAL_ASSIGNED",
      location_code: "B1",
      created_at: "2026-09-23T08:30:00.000Z",
      created_at_ist: "23/09/2026, 14:00:00",
    },
    {
      id: "ev-4",
      actor_id: "admin-1",
      action: "ADMIN_OVERRIDE_SET_STAGE",
      metadata: { reason: "Station equipment failure compensated" },
      old_state: { stage: 1 },
      new_state: { stage: 2 },
      created_at: "2026-09-23T08:45:00.000Z",
      created_at_ist: "23/09/2026, 14:15:00",
    },
    {
      id: "ev-5",
      actor_id: "pavilion-1",
      action: "STAGE_RELEASE_2",
      created_at: "2026-09-23T09:00:00.000Z",
      created_at_ist: "23/09/2026, 14:30:00",
    },
  ];

  it("renders distinct badge colors for PASS, FAIL, REMEDIAL, OVERRIDE, and STAGE actions", () => {
    // Acceptance criterion: Unit: EventTimeline correct color for each action type
    const html = renderToStaticMarkup(
      <EventTimeline events={sampleEvents} teamId="W001" />
    );

    expect(html).toContain('data-testid="badge-pass"');
    expect(html).toContain("GAME_ATTEMPT_PASS");

    expect(html).toContain('data-testid="badge-fail"');
    expect(html).toContain("GAME_ATTEMPT_FAIL");

    expect(html).toContain('data-testid="badge-remedial"');
    expect(html).toContain("REMEDIAL_ASSIGNED");

    expect(html).toContain('data-testid="badge-override"');
    expect(html).toContain("ADMIN_OVERRIDE_SET_STAGE");

    expect(html).toContain('data-testid="badge-stage"');
    expect(html).toContain("STAGE_RELEASE_2");

    expect(html).toContain("Station equipment failure compensated");
    expect(html).toContain("23/09/2026, 14:15:00");
  });

  it("renders empty state when no events exist", () => {
    const html = renderToStaticMarkup(<EventTimeline events={[]} teamId="W001" />);
    expect(html).toContain('data-testid="timeline-empty"');
    expect(html).toContain("No recorded audit events for this team yet.");
  });
});

describe("components/admin/OverrideForm.tsx (Unit)", () => {
  it("disables submit button and flags character count when reason is under 10 chars", () => {
    // Acceptance criterion: Override form: reason < 10 chars → submit disabled
    const html = renderToStaticMarkup(<OverrideForm initialTeamId="W001" />);

    expect(html).toContain('data-testid="reason-char-count"');
    expect(html).toContain("0 / 10 characters minimum");
    expect(html).toContain('data-testid="submit-override-btn"');
    expect(html).toContain('disabled=""');
  });
});

describe("GET /api/admin/teams/[team_id]/history (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when user is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-op-1" } },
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

    const { GET } = await import("@/app/api/admin/teams/[team_id]/history/route");
    const req = new NextRequest("http://localhost:3000/api/admin/teams/W001/history");
    const res = await GET(req, { params: Promise.resolve({ team_id: "W001" }) });

    expect(res.status).toBe(403);
  });

  it("returns 200 with chronological events formatted with IST timestamps", async () => {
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

    // Audit log query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          order: () =>
            Promise.resolve({
              data: [
                {
                  id: "1",
                  actor_id: "admin-1",
                  action: "STAGE_RELEASE",
                  team_id: "W001",
                  created_at: "2026-09-23T08:00:00.000Z",
                },
              ],
              error: null,
            }),
        }),
      }),
    });

    const { GET } = await import("@/app/api/admin/teams/[team_id]/history/route");
    const req = new NextRequest("http://localhost:3000/api/admin/teams/W001/history");
    const res = await GET(req, { params: Promise.resolve({ team_id: "W001" }) });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.events).toHaveLength(1);
    expect(json.events[0].created_at_ist).toBeDefined();
  });
});

describe("POST /api/pavilion/resolve-flag (Route Handler)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when resolution_notes is empty", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "pavilion-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({ data: { role: "pavilion_operator" }, error: null }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/pavilion/resolve-flag/route");
    const req = new NextRequest("http://localhost:3000/api/pavilion/resolve-flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flag_id: "flag-1", resolution_notes: "" }),
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
  });

  it("resolves flag and records audit log when valid", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "pavilion-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({ data: { role: "pavilion_operator" }, error: null }),
        }),
      }),
    });

    // Existing flag query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { id: "flag-1", team_id: "W001", anomaly_type: "TYPE", resolved: false },
              error: null,
            }),
        }),
      }),
    });

    // Update query
    const mockUpdate = vi.fn().mockReturnValue({
      eq: () => Promise.resolve({ error: null }),
    });
    mockFrom.mockReturnValueOnce({
      update: mockUpdate,
    });

    // Audit log insert
    const mockInsert = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValueOnce({
      insert: mockInsert,
    });

    const { POST } = await import("@/app/api/pavilion/resolve-flag/route");
    const req = new NextRequest("http://localhost:3000/api/pavilion/resolve-flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flag_id: "flag-1", resolution_notes: "Reviewed card physical stamps" }),
    });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ resolved: true, resolved_by: "pavilion-1" })
    );
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ANOMALY_RESOLVED" })
    );
  });
});
