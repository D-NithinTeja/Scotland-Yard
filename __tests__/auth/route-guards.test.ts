/**
 * TASK-013 — Tests for route guards and getProfile helper.
 *
 * Requirements satisfied:
 *   - FR-001: All users must authenticate before accessing any feature
 *   - FR-002: Three roles: Super Admin, Pavilion Operator, Location Operator
 *   - FR-004: No anonymous operational access
 *   - FR-009: Authorization enforced at server/layout boundary
 *
 * Acceptance criteria covered:
 *   ✓ location_operator navigating to /admin → redirect to /unauthorized
 *   ✓ pavilion_operator navigating to /location → redirect to /unauthorized
 *   ✓ super_admin can access all areas (/admin, /pavilion, /location)
 *   ✓ getProfile returns null for unauthenticated session
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock next/navigation
const mockRedirect = vi.fn();
vi.mock("next/navigation", () => ({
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
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

// Mock getProfile for layout tests
const mockGetProfile = vi.fn();
vi.mock("@/lib/auth/getProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/getProfile")>();
  return {
    ...actual,
    getProfile: () => mockGetProfile(),
  };
});

describe("lib/auth/getProfile.ts (Unit)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null for unauthenticated session (no user)", async () => {
    // Required test: getProfile returns null for unauthenticated session
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });

    // Use unmocked getProfile implementation by requiring the module directly
    const actual = await vi.importActual<typeof import("@/lib/auth/getProfile")>(
      "@/lib/auth/getProfile"
    );
    const profile = await actual.getProfile();
    expect(profile).toBeNull();
  });

  it("returns null when auth service returns an error", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("JWT expired"),
    });

    const actual = await vi.importActual<typeof import("@/lib/auth/getProfile")>(
      "@/lib/auth/getProfile"
    );
    const profile = await actual.getProfile();
    expect(profile).toBeNull();
  });

  it("returns null when profile row is not found in user_profiles", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "user-without-profile", email: "user@test.com" } },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: new Error("Row not found"),
          }),
        }),
      }),
    });

    const actual = await vi.importActual<typeof import("@/lib/auth/getProfile")>(
      "@/lib/auth/getProfile"
    );
    const profile = await actual.getProfile();
    expect(profile).toBeNull();
  });

  it("returns mapped UserProfile when user and profile exist", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: { id: "user-loc-1", email: "operator-b1@event.nitk.edu" },
      },
      error: null,
    });

    mockFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: "user-loc-1",
              role: "location_operator",
              assigned_station: "B1",
            },
            error: null,
          }),
        }),
      }),
    });

    const actual = await vi.importActual<typeof import("@/lib/auth/getProfile")>(
      "@/lib/auth/getProfile"
    );
    const profile = await actual.getProfile();
    expect(profile).toEqual({
      id: "user-loc-1",
      email: "operator-b1@event.nitk.edu",
      role: "location_operator",
      assigned_station: "B1",
    });
  });
});

describe("Route Guard Layouts (Role Access Control)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ─── Admin Layout (/admin/**) ───────────────────────────────────────────────

  describe("app/(admin)/layout.tsx", () => {
    it("redirects unauthenticated user to /login", async () => {
      mockGetProfile.mockResolvedValueOnce(null);

      const AdminLayout = (await import("@/app/(admin)/layout")).default;
      await expect(
        AdminLayout({ children: "Admin Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/login");
    });

    it("redirects location_operator to /unauthorized", async () => {
      // Required acceptance criterion: location_operator navigating to /admin → redirect to /unauthorized
      mockGetProfile.mockResolvedValueOnce({
        id: "loc-user-id",
        role: "location_operator",
        assigned_station: "B1",
      });

      const AdminLayout = (await import("@/app/(admin)/layout")).default;
      await expect(
        AdminLayout({ children: "Admin Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/unauthorized");
    });

    it("redirects pavilion_operator to /unauthorized", async () => {
      mockGetProfile.mockResolvedValueOnce({
        id: "pav-user-id",
        role: "pavilion_operator",
        assigned_station: null,
      });

      const AdminLayout = (await import("@/app/(admin)/layout")).default;
      await expect(
        AdminLayout({ children: "Admin Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/unauthorized");
    });

    it("allows super_admin to access /admin", async () => {
      mockGetProfile.mockResolvedValueOnce({
        id: "admin-user-id",
        role: "super_admin",
        assigned_station: null,
      });

      const AdminLayout = (await import("@/app/(admin)/layout")).default;
      const res = await AdminLayout({ children: "Admin Content" });
      expect(mockRedirect).not.toHaveBeenCalled();
      expect(res).toBeDefined();
    });
  });

  // ─── Pavilion Layout (/pavilion/**) ─────────────────────────────────────────

  describe("app/(pavilion)/layout.tsx", () => {
    it("redirects unauthenticated user to /login", async () => {
      mockGetProfile.mockResolvedValueOnce(null);

      const PavilionLayout = (await import("@/app/(pavilion)/layout")).default;
      await expect(
        PavilionLayout({ children: "Pavilion Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/login");
    });

    it("redirects location_operator to /unauthorized", async () => {
      mockGetProfile.mockResolvedValueOnce({
        id: "loc-user-id",
        role: "location_operator",
        assigned_station: "A1",
      });

      const PavilionLayout = (await import("@/app/(pavilion)/layout")).default;
      await expect(
        PavilionLayout({ children: "Pavilion Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/unauthorized");
    });

    it("allows pavilion_operator to access /pavilion", async () => {
      mockGetProfile.mockResolvedValueOnce({
        id: "pav-user-id",
        role: "pavilion_operator",
        assigned_station: null,
      });

      const PavilionLayout = (await import("@/app/(pavilion)/layout")).default;
      const res = await PavilionLayout({ children: "Pavilion Content" });
      expect(mockRedirect).not.toHaveBeenCalled();
      expect(res).toBeDefined();
    });

    it("allows super_admin to access /pavilion (super_admin can access all areas)", async () => {
      // Required acceptance criterion: super_admin can access all areas
      mockGetProfile.mockResolvedValueOnce({
        id: "admin-user-id",
        role: "super_admin",
        assigned_station: null,
      });

      const PavilionLayout = (await import("@/app/(pavilion)/layout")).default;
      const res = await PavilionLayout({ children: "Pavilion Content" });
      expect(mockRedirect).not.toHaveBeenCalled();
      expect(res).toBeDefined();
    });
  });

  // ─── Location Layout (/location/**) ─────────────────────────────────────────

  describe("app/(location)/layout.tsx", () => {
    it("redirects unauthenticated user to /login", async () => {
      mockGetProfile.mockResolvedValueOnce(null);

      const LocationLayout = (await import("@/app/(location)/layout")).default;
      await expect(
        LocationLayout({ children: "Location Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/login");
    });

    it("redirects pavilion_operator to /unauthorized", async () => {
      // Required acceptance criterion: pavilion_operator navigating to /location → redirect to /unauthorized
      mockGetProfile.mockResolvedValueOnce({
        id: "pav-user-id",
        role: "pavilion_operator",
        assigned_station: null,
      });

      const LocationLayout = (await import("@/app/(location)/layout")).default;
      await expect(
        LocationLayout({ children: "Location Content" })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(mockRedirect).toHaveBeenCalledWith("/unauthorized");
    });

    it("allows location_operator to access /location", async () => {
      mockGetProfile.mockResolvedValueOnce({
        id: "loc-user-id",
        role: "location_operator",
        assigned_station: "B1",
      });

      const LocationLayout = (await import("@/app/(location)/layout")).default;
      const res = await LocationLayout({ children: "Location Content" });
      expect(mockRedirect).not.toHaveBeenCalled();
      expect(res).toBeDefined();
    });

    it("allows super_admin to access /location (super_admin can access all areas)", async () => {
      // Required acceptance criterion: super_admin can access all areas
      mockGetProfile.mockResolvedValueOnce({
        id: "admin-user-id",
        role: "super_admin",
        assigned_station: null,
      });

      const LocationLayout = (await import("@/app/(location)/layout")).default;
      const res = await LocationLayout({ children: "Location Content" });
      expect(mockRedirect).not.toHaveBeenCalled();
      expect(res).toBeDefined();
    });
  });
});
