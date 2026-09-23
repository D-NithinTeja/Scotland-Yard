/**
 * TASK-027 — Tests for Remedial Fail API and Remedial Fail UI.
 *
 * Requirements satisfied:
 *   - FR-026: Failed remedial task sends team back to original station queue; no nested remedial (RULE-019)
 *   - FR-049 / FR-051: Immutable audit log entry
 *   - RULE-019: Remedial tasks do not generate nested remedial tasks
 *
 * Acceptance criteria covered:
 *   ✓ remedial_assignments.status updated to FAILED_BACK_TO_QUEUE
 *   ✓ No new remedial_assignment created
 *   ✓ Audit entry created
 *   ✓ UI shows correct original failed location and return instruction
 *   ✓ 401 unauthenticated, 403 unauthorized
 *   ✓ 400 when no PENDING remedial assignment at this station
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { RemedialFailCard } from "@/components/location/RemedialFailCard";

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

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

function createJsonPostRequest(body: any): NextRequest {
  const url = new URL("http://localhost:3000/api/location/remedial-fail");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/location/remedial-fail (API Route)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/location/remedial-fail/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(401);
  });

  it("returns 403 when caller is a pavilion_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-1" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "pavilion_operator", assigned_station: null },
              error: null,
            }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/location/remedial-fail/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(403);
  });

  it("returns 400 when no PENDING remedial assignment exists at caller station", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-op-1" } },
      error: null,
    });

    // Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "location_operator", assigned_station: "A1" },
              error: null,
            }),
        }),
      }),
    });

    // Remedial assignment query -> null
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: null, error: null }),
            }),
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/location/remedial-fail/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("NO_PENDING_REMEDIAL");
  });

  it("updates assignment status to FAILED_BACK_TO_QUEUE and creates audit entry without creating new assignment", async () => {
    // Acceptance criterion: remedial_assignments.status updated to FAILED_BACK_TO_QUEUE
    // Acceptance criterion: No new remedial_assignment created
    // Acceptance criterion: Audit entry created
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-op-1" } },
      error: null,
    });

    // 1. Profile query
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { role: "location_operator", assigned_station: "A1" },
              error: null,
            }),
        }),
      }),
    });

    // 2. Select pending remedial assignment
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: {
                    id: "rem-assign-uuid-1",
                    failed_location: "B1",
                    remedial_location: "A1",
                  },
                  error: null,
                }),
            }),
          }),
        }),
      }),
    });

    // 3. Update remedial_assignments
    const mockUpdateAssignment = vi.fn().mockReturnValue({
      eq: () => Promise.resolve({ error: null }),
    });
    mockFrom.mockReturnValueOnce({
      update: mockUpdateAssignment,
    });

    // 4. Insert audit_log
    const mockInsertAudit = vi.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValueOnce({
      insert: mockInsertAudit,
    });

    const { POST } = await import("@/app/api/location/remedial-fail/route");
    const req = createJsonPostRequest({ team_id: "W001" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.updated).toBe(true);
    expect(json.failed_location).toBe("B1");
    expect(json.remedial_location).toBe("A1");

    // Status updated to FAILED_BACK_TO_QUEUE
    expect(mockUpdateAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED_BACK_TO_QUEUE",
        completed_by: "user-op-1",
      })
    );

    // Audit log entry created
    expect(mockInsertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "REMEDIAL_FAILED_BACK_TO_QUEUE",
        team_id: "W001",
        location_code: "A1",
        new_state: expect.objectContaining({
          status: "FAILED_BACK_TO_QUEUE",
        }),
        metadata: expect.objectContaining({
          no_nested_remedial: true,
        }),
      })
    );
  });
});

describe("components/location/RemedialFailCard (Unit)", () => {
  it("renders heading with correct original failed location and DONE button", () => {
    // Acceptance criterion: UI shows correct original failed location
    const html = renderToStaticMarkup(
      <RemedialFailCard
        teamId="W001"
        stationCode="A1"
        stationName="STEP"
        initialFailedLocation="B1"
      />
    );

    expect(html).toContain('data-testid="remedial-fail-heading"');
    expect(html).toContain("REMEDIAL TASK FAILED — Return to queue for B1 (LHC-D)");
    expect(html).toContain('data-testid="return-instruction"');
    expect(html).toContain("Direct team back to B1 (LHC-D) to re-join queue.");
    expect(html).toContain("No nested remedial task is assigned");
    expect(html).toContain('data-testid="done-button"');
    expect(html).toContain("DONE");
  });
});
