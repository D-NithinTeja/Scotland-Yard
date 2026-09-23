/**
 * TASK-031 — Tests for Discrepancy Logging & Card Replacement APIs.
 *
 * Endpoints covered:
 *   - POST /api/pavilion/discrepancy
 *   - POST /api/pavilion/card-replacement
 *
 * Requirements satisfied:
 *   - FR-031: Pavilion Operator inspects physical cards vs DB and logs discrepancies
 *   - FR-033: Pavilion Operator issues replacement card, recording reason (sequential replacement_number)
 *   - FR-035: Card discrepancies surfaced to Super Admins as anomaly flags
 *   - FR-049: Audit log records discrepancy logging and card replacements
 *   - RULE-017: Discrepancy types: 'DB_COMPLETE_STICKER_MISSING' or 'STICKER_PRESENT_DB_INCOMPLETE'
 *   - RULE-018: Reason is required; replacement_number is 1-based sequential per team
 *
 * Acceptance criteria covered:
 *   ✓ Discrepancy: anomaly_flags row + audit_log row created
 *   ✓ Card replacement: sequential replacement_number per team (first=1, second=2)
 *   ✓ Card replacement with empty reason → 400
 *   ✓ Non-pavilion-or-admin → 403
 *   ✓ Unauthenticated → 401
 *   ✓ Unknown team → 404
 *   ✓ Concurrency risk: 409 conflict handled when unique constraint fails
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

function createJsonPostRequest(pathname: string, body: any): NextRequest {
  const url = new URL(`http://localhost:3000${pathname}`);
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/pavilion/discrepancy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "W001",
      location_code: "A1",
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is a location_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "location_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "W001",
      location_code: "A1",
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("FORBIDDEN");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      location_code: "A1",
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.error).toContain("team_id");
  });

  it("returns 400 when location_code is invalid", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "W001",
      location_code: "Z9", // invalid
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.error).toContain("location_code");
  });

  it("returns 400 when discrepancy_type is invalid", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "W001",
      location_code: "A1",
      discrepancy_type: "UNKNOWN_TYPE",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.error).toContain("discrepancy_type");
  });

  it("returns 404 when team does not exist", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: null,
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "NONEXISTENT",
      location_code: "A1",
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
    });

    const res = await POST(req);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });

  it("successfully creates anomaly_flags row + audit_log row when logged by pavilion_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    const mockFlagInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "flag-uuid-001",
            detected_at: "2026-09-23T10:00:00.000Z",
          },
          error: null,
        }),
      }),
    });

    const mockAuditInsert = vi.fn().mockResolvedValue({
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: { team_id: "W001" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "anomaly_flags") {
        return {
          insert: mockFlagInsert,
        };
      }
      if (table === "audit_log") {
        return {
          insert: mockAuditInsert,
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/discrepancy/route");
    const req = createJsonPostRequest("/api/pavilion/discrepancy", {
      team_id: "w001", // test lowercase normalization
      location_code: "a1",
      discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
      notes: "Card is missing sticker 1 even though DB shows complete",
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();

    expect(body.flag_id).toBe("flag-uuid-001");
    expect(body.logged_at_ist).toBeDefined();

    // Verify anomaly_flags insert payload
    expect(mockFlagInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: "W001",
        anomaly_type: "DB_COMPLETE_STICKER_MISSING",
        resolved: false,
      })
    );

    // Verify audit_log insert payload
    expect(mockAuditInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_id: "user-pav-123",
        action: "LOG_DISCREPANCY",
        team_id: "W001",
        location_code: "A1",
        metadata: expect.objectContaining({
          discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
          notes: "Card is missing sticker 1 even though DB shows complete",
        }),
      })
    );
  });
});

describe("POST /api/pavilion/card-replacement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("No session"),
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "Card damaged in rain",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is a location_operator", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-loc-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "location_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "Lost card",
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("FORBIDDEN");
  });

  it("returns 400 when reason is empty or whitespace only", async () => {
    // Acceptance criterion: Card replacement with empty reason → 400
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "   ", // whitespace only
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.error).toContain("Reason is required");
  });

  it("returns 400 when team_id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      reason: "Card fell in mud",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
    expect(body.error).toContain("team_id");
  });

  it("returns 404 when team does not exist in database", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: null,
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "UNKNOWN_TEAM",
      reason: "Lost card",
    });

    const res = await POST(req);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });

  it("calculates replacement_number = 1 for the first replacement", async () => {
    // Acceptance criterion: Integration: first replacement → replacement_number=1
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    const mockReplacementInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "replacement-uuid-1",
            replacement_number: 1,
            issued_at: "2026-09-23T11:00:00.000Z",
          },
          error: null,
        }),
      }),
    });

    const mockAuditInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: { team_id: "W001" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "card_replacements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              count: 0, // no previous replacements
              data: null,
              error: null,
            }),
          }),
          insert: mockReplacementInsert,
        };
      }
      if (table === "audit_log") {
        return {
          insert: mockAuditInsert,
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "Card lost near SAC",
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();

    expect(body.replacement_id).toBe("replacement-uuid-1");
    expect(body.replacement_number).toBe(1);
    expect(body.issued_at_ist).toBeDefined();

    expect(mockReplacementInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        team_id: "W001",
        reason: "Card lost near SAC",
        replacement_number: 1,
        issued_by: "user-pav-123",
      })
    );

    expect(mockAuditInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_id: "user-pav-123",
        action: "CARD_REPLACEMENT",
        team_id: "W001",
        metadata: expect.objectContaining({
          replacement_number: 1,
          reason: "Card lost near SAC",
        }),
      })
    );
  });

  it("calculates replacement_number = 2 for the second replacement", async () => {
    // Acceptance criterion: Integration: second → 2
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    const mockReplacementInsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: {
            id: "replacement-uuid-2",
            replacement_number: 2,
            issued_at: "2026-09-23T11:30:00.000Z",
          },
          error: null,
        }),
      }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: { team_id: "W001" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "card_replacements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              count: 1, // 1 previous replacement exists
              data: null,
              error: null,
            }),
          }),
          insert: mockReplacementInsert,
        };
      }
      if (table === "audit_log") {
        return {
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "Second card damaged in rain",
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();

    expect(body.replacement_id).toBe("replacement-uuid-2");
    expect(body.replacement_number).toBe(2);

    expect(mockReplacementInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        replacement_number: 2,
      })
    );
  });

  it("handles concurrent replacement collision with 409 conflict", async () => {
    // Risk / Edge Case: concurrent card replacement for same team
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pav-123" } },
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "user_profiles") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { role: "pavilion_operator" },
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
                data: { team_id: "W001" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "card_replacements") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              count: 0,
              data: null,
              error: null,
            }),
          }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: null,
                error: {
                  code: "23505",
                  message:
                    "duplicate key value violates unique constraint uq_card_replacements_team_number",
                },
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/pavilion/card-replacement/route");
    const req = createJsonPostRequest("/api/pavilion/card-replacement", {
      team_id: "W001",
      reason: "Simultaneous request",
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("CONFLICT");
  });
});
