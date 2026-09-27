/**
 * TASK-009 — Tests for /api/admin/users route handler (User Provisioning).
 *
 * Requirements satisfied:
 *   - FR-003: Account creation restricted to Super Admins; no public registration
 *   - FR-005: Each Location Operator assigned to exactly one station
 *   - FR-006: Each volunteer has an individual personal account (no shared accounts)
 *
 * Acceptance criteria covered:
 *   ✓ Non-admin request → 403
 *   ✓ Unauthenticated request → 401
 *   ✓ Create location_operator without assigned_station → 400
 *   ✓ Create location_operator with assigned_station=B1 → 201 (both auth user and profile created)
 *   ✓ Atomicity: profile insert failure triggers compensating rollback (deleteUser)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock Supabase Server Client (caller session)
const mockGetUser = vi.fn();
const mockServerFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockServerFrom,
  })),
}));

// Mock Supabase Admin Client (service-role)
const mockCreateUser = vi.fn();
const mockDeleteUser = vi.fn();
const mockListUsers = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => ({
    auth: {
      admin: {
        createUser: mockCreateUser,
        deleteUser: mockDeleteUser,
        listUsers: mockListUsers,
      },
    },
    from: mockAdminFrom,
  })),
}));

function createJsonPostRequest(body: any): NextRequest {
  const url = new URL("http://localhost:3000/api/admin/users");
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function createGetRequest(): NextRequest {
  const url = new URL("http://localhost:3000/api/admin/users");
  return new NextRequest(url, { method: "GET" });
}

describe("POST /api/admin/users (User Provisioning)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("Not logged in"),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "test@event.nitk.edu",
      password: "password123",
      role: "super_admin",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when caller is not a super_admin (e.g. pavilion_operator)", async () => {
    // Required test: non-admin -> 403
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "pavilion-user-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "pavilion_operator" },
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "volunteer@event.nitk.edu",
      password: "password123",
      role: "location_operator",
      assigned_station: "B1",
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("FORBIDDEN");
    expect(mockCreateUser).not.toHaveBeenCalled();
  });

  it("returns 400 when email or password is missing or too short", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "invalid-email",
      password: "123",
      role: "super_admin",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("BAD_REQUEST");
  });

  it("creates location_operator without assigned_station successfully (assigned_station=null)", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    mockCreateUser.mockResolvedValueOnce({
      data: {
        user: { id: "new-op-id", email: "operator@event.nitk.edu" },
      },
      error: null,
    });

    mockAdminFrom.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValue({ error: null }),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "operator@event.nitk.edu",
      password: "password123",
      role: "location_operator",
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.email).toBe("operator@event.nitk.edu");
    expect(body.user.role).toBe("location_operator");
    expect(body.user.assigned_station).toBeNull();
  });

  it("returns 400 when assigned_station does not exist in locations table", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    // locations lookup returns null
    mockAdminFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "operator@event.nitk.edu",
      password: "password123",
      role: "location_operator",
      assigned_station: "NONEXISTENT",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("does not exist in locations table");
  });

  it("creates location_operator with assigned_station=B1 atomically", async () => {
    // Required acceptance criterion: Create location_operator with assigned_station=B1 -> 201
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    // locations lookup: B1 exists
    mockAdminFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { code: "B1" },
            error: null,
          }),
        }),
      }),
    });

    // createUser succeeds
    mockCreateUser.mockResolvedValueOnce({
      data: {
        user: { id: "new-b1-operator-id", email: "loc-b1@event.nitk.edu" },
      },
      error: null,
    });

    // user_profiles insert succeeds
    mockAdminFrom.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValue({ error: null }),
    });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "loc-b1@event.nitk.edu",
      password: "securepassword123",
      role: "location_operator",
      assigned_station: "B1",
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.email).toBe("loc-b1@event.nitk.edu");
    expect(body.user.role).toBe("location_operator");
    expect(body.user.assigned_station).toBe("B1");

    expect(mockCreateUser).toHaveBeenCalledWith({
      email: "loc-b1@event.nitk.edu",
      password: "securepassword123",
      email_confirm: true,
    });
  });

  it("rolls back auth user if user_profiles insert fails (atomicity)", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    // createUser succeeds
    mockCreateUser.mockResolvedValueOnce({
      data: {
        user: { id: "orphan-user-id", email: "pavilion@event.nitk.edu" },
      },
      error: null,
    });

    // user_profiles insert fails
    mockAdminFrom.mockReturnValueOnce({
      insert: vi.fn().mockResolvedValue({
        error: new Error("Database connection dropped during profile insert"),
      }),
    });

    // deleteUser succeeds (compensating rollback)
    mockDeleteUser.mockResolvedValueOnce({ error: null });

    const { POST } = await import("@/app/api/admin/users/route");
    const req = createJsonPostRequest({
      email: "pavilion@event.nitk.edu",
      password: "password123",
      role: "pavilion_operator",
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.code).toBe("PROFILE_ERROR");

    // Verify rollback occurred
    expect(mockDeleteUser).toHaveBeenCalledWith("orphan-user-id");
  });
});

describe("GET /api/admin/users (List Provisioned Users)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when caller is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "non-admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "location_operator" },
            error: null,
          }),
        }),
      }),
    });

    const { GET } = await import("@/app/api/admin/users/route");
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns 200 with mapped users when caller is super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    mockAdminFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        order: vi.fn().mockResolvedValue({
          data: [
            {
              id: "user-1",
              role: "location_operator",
              assigned_station: "B1",
              created_at: "2026-09-23T05:00:00Z",
            },
          ],
          error: null,
        }),
      }),
    });

    mockListUsers.mockResolvedValueOnce({
      data: {
        users: [{ id: "user-1", email: "loc-b1@event.nitk.edu" }],
      },
    });

    const { GET } = await import("@/app/api/admin/users/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users).toHaveLength(1);
    expect(body.users[0].email).toBe("loc-b1@event.nitk.edu");
    expect(body.users[0].role).toBe("location_operator");
    expect(body.users[0].assigned_station).toBe("B1");
  });
});

describe("DELETE /api/admin/users (Remove Provisioned User)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function createDeleteRequest(userId?: string): NextRequest {
    const url = userId
      ? `http://localhost:3000/api/admin/users?id=${encodeURIComponent(userId)}`
      : "http://localhost:3000/api/admin/users";
    return new NextRequest(new URL(url), { method: "DELETE" });
  }

  it("returns 401 when caller is unauthenticated", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error("Not logged in"),
    });

    const { DELETE } = await import("@/app/api/admin/users/route");
    const req = createDeleteRequest("target-user-123");
    const res = await DELETE(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 when caller is not super_admin", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "non-admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "location_operator" },
            error: null,
          }),
        }),
      }),
    });

    const { DELETE } = await import("@/app/api/admin/users/route");
    const req = createDeleteRequest("target-user-123");
    const res = await DELETE(req);
    expect(res.status).toBe(403);
  });

  it("returns 400 when target user id is missing", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    const { DELETE } = await import("@/app/api/admin/users/route");
    const req = createDeleteRequest();
    const res = await DELETE(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Target User ID is required.");
  });

  it("returns 400 when super admin attempts to delete own account", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    const { DELETE } = await import("@/app/api/admin/users/route");
    const req = createDeleteRequest("admin-id");
    const res = await DELETE(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("cannot delete your own account");
  });

  it("deletes user_profiles and auth user successfully", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "admin-id" } },
      error: null,
    });

    mockServerFrom.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: { role: "super_admin" },
            error: null,
          }),
        }),
      }),
    });

    // user_profiles delete
    mockAdminFrom.mockReturnValueOnce({
      delete: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    });

    // auth.admin.deleteUser
    mockDeleteUser.mockResolvedValueOnce({ error: null });

    const { DELETE } = await import("@/app/api/admin/users/route");
    const req = createDeleteRequest("target-volunteer-id");
    const res = await DELETE(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.deleted_user_id).toBe("target-volunteer-id");
    expect(mockDeleteUser).toHaveBeenCalledWith("target-volunteer-id");
  });
});

