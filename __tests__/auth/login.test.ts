/**
 * TASK-008 — Tests for login/logout actions and LoginForm component.
 *
 * Requirements satisfied:
 *   - FR-001: All users must authenticate before accessing any feature
 *   - FR-003: No public registration (no sign up link)
 *   - FR-004: No participant accounts / anonymous access
 *   - FR-007: Secure logout
 *   - NFR-006: Managed authentication via Supabase Auth
 *   - NFR-008: Session management
 */

import { readFileSync } from "fs";
import { join } from "path";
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
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signOut: mockSignOut,
    },
    from: mockFrom,
  })),
}));

describe("app/(auth)/login/actions.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("login action", () => {
    it("returns an error if email is missing", async () => {
      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("password", "secret123");

      const result = await login(undefined, formData);
      expect(result.error).toBe("Please enter both email and password.");
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it("returns an error if password is missing", async () => {
      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("email", "admin@event.nitk.edu");

      const result = await login(undefined, formData);
      expect(result.error).toBe("Please enter both email and password.");
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it("returns 'Invalid credentials' on authentication error", async () => {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: null },
        error: new Error("Invalid login credentials"),
      });

      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("email", "admin@event.nitk.edu");
      formData.set("password", "wrongpassword");

      const result = await login(undefined, formData);
      expect(result.error).toBe("Invalid credentials");
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: "admin@event.nitk.edu",
        password: "wrongpassword",
      });
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it("redirects super_admin to /admin/dashboard on successful login", async () => {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: "user-super-admin-id" } },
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

      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("email", "admin@event.nitk.edu");
      formData.set("password", "correctpassword");

      await expect(login(undefined, formData)).rejects.toThrow("NEXT_REDIRECT");
      expect(mockRedirect).toHaveBeenCalledWith("/admin/dashboard");
    });

    it("redirects pavilion_operator to /pavilion on successful login", async () => {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: "user-pavilion-id" } },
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

      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("email", "pavilion@event.nitk.edu");
      formData.set("password", "correctpassword");

      await expect(login(undefined, formData)).rejects.toThrow("NEXT_REDIRECT");
      expect(mockRedirect).toHaveBeenCalledWith("/pavilion");
    });

    it("redirects location_operator to /location on successful login", async () => {
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: { id: "user-location-id" } },
        error: null,
      });

      mockFrom.mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { role: "location_operator" },
              error: null,
            }),
          }),
        }),
      });

      const { login } = await import("@/app/(auth)/login/actions");
      const formData = new FormData();
      formData.set("email", "loc-b1@event.nitk.edu");
      formData.set("password", "correctpassword");

      await expect(login(undefined, formData)).rejects.toThrow("NEXT_REDIRECT");
      expect(mockRedirect).toHaveBeenCalledWith("/location");
    });
  });

  describe("logout action", () => {
    it("calls supabase.auth.signOut() and redirects to /login", async () => {
      mockSignOut.mockResolvedValueOnce({ error: null });

      const { logout } = await import("@/app/(auth)/login/actions");
      await expect(logout()).rejects.toThrow("NEXT_REDIRECT");

      expect(mockSignOut).toHaveBeenCalled();
      expect(mockRedirect).toHaveBeenCalledWith("/login");
    });
  });
});

describe("components/auth/LoginForm.tsx — structural security checks", () => {
  const formPath = join(
    process.cwd(),
    "components",
    "auth",
    "LoginForm.tsx"
  );
  const formSrc = readFileSync(formPath, "utf-8");

  it("contains email and password inputs", () => {
    expect(formSrc).toContain('type="email"');
    expect(formSrc).toContain('type="password"');
  });

  it("does NOT contain public registration / sign up links", () => {
    // FR-003: Account creation restricted to Super Admins; no public registration
    expect(formSrc).not.toMatch(/href=.*(signup|sign-up|register)/i);
    expect(formSrc).not.toMatch(/create account/i);
    expect(formSrc).not.toMatch(/register now/i);
  });

  it("does NOT contain forgot password link (admin resets via dashboard)", () => {
    expect(formSrc).not.toMatch(/href=.*(forgot-password|reset-password)/i);
    expect(formSrc).not.toMatch(/forgot password/i);
  });

  it("displays loading indicator when form submission is pending", () => {
    expect(formSrc).toContain("Signing in...");
    expect(formSrc).toContain("disabled={isPending}");
  });

  it("indicates that this is a staff-only portal", () => {
    expect(formSrc).toContain("Staff Only");
    expect(formSrc).toContain("Super Admins");
  });
});
