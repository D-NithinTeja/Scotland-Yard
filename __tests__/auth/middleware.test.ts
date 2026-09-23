/**
 * TASK-008 — Tests for lib/supabase/middleware.ts
 *
 * Requirements satisfied:
 *   - FR-001: All users must authenticate before accessing any feature
 *   - FR-004: No participant accounts; no anonymous operational access
 *   - FR-007: Secure logout and appropriate session expiration
 *   - NFR-006: Managed authentication via Supabase Auth
 *   - NFR-008: 8-hour session for event day
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock @supabase/ssr
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

describe("lib/supabase/middleware.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-123";
  });

  function createMockRequest(path: string): NextRequest {
    const url = new URL(`http://localhost:3000${path}`);
    return new NextRequest(url);
  }

  it("redirects unauthenticated user accessing /admin to /login", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/admin");
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("redirects unauthenticated user accessing /pavilion to /login", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/pavilion");
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("redirects unauthenticated user accessing /location to /login", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/location");
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("allows unauthenticated user to access /login without redirect", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/login");
    const res = await updateSession(req);

    // 200 OK (no redirect)
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("redirects authenticated super_admin visiting /login to /admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-super-admin" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/login");
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/admin");
  });

  it("redirects authenticated pavilion_operator visiting /login to /pavilion", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-pavilion" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "pavilion_operator" },
            error: null,
          }),
        }),
      }),
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/login");
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/pavilion");
  });

  it("allows authenticated user to access protected routes without redirect", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-super-admin" } },
      error: null,
    });

    const { updateSession } = await import("@/lib/supabase/middleware");
    const req = createMockRequest("/admin");
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });
});
