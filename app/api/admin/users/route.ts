import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/users
 * Returns list of provisioned users with their profiles.
 * Restricted to Super Admins.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // Verify caller is super_admin
  const { data: callerProfile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (callerProfile?.role !== "super_admin") {
    return NextResponse.json(
      { error: "Forbidden: Super Admin access required", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const admin = createAdminClient();

  const [profilesRes, usersRes] = await Promise.all([
    admin
      .from("user_profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    admin.auth.admin.listUsers(),
  ]);

  if (profilesRes.error) {
    return NextResponse.json(
      { error: profilesRes.error.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  const emailMap = new Map<string, string>();
  if (usersRes.data?.users) {
    for (const u of usersRes.data.users) {
      if (u.email) {
        emailMap.set(u.id, u.email);
      }
    }
  }

  const users = (profilesRes.data || []).map((p) => ({
    id: p.id,
    email: emailMap.get(p.id) || "Unknown",
    role: p.role,
    assigned_station: p.assigned_station,
    created_at: p.created_at,
  }));

  return NextResponse.json({ users });
}

/**
 * POST /api/admin/users
 * Provisions a new staff/volunteer account.
 * Atomically creates auth user and user_profiles row with rollback on error.
 * Restricted to Super Admins.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // Verify caller is super_admin
  const { data: callerProfile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (callerProfile?.role !== "super_admin") {
    return NextResponse.json(
      { error: "Forbidden: Super Admin access required", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  const { email, password, role, assigned_station } = body || {};

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json(
      {
        error: "A valid email address is required.",
        code: "BAD_REQUEST",
        field: "email",
      },
      { status: 400 }
    );
  }

  if (!password || typeof password !== "string" || password.length < 6) {
    return NextResponse.json(
      {
        error: "Password must be at least 6 characters.",
        code: "BAD_REQUEST",
        field: "password",
      },
      { status: 400 }
    );
  }

  const validRoles = ["super_admin", "pavilion_operator", "location_operator"];
  if (!role || !validRoles.includes(role)) {
    return NextResponse.json(
      {
        error: `Role must be one of: ${validRoles.join(", ")}`,
        code: "BAD_REQUEST",
        field: "role",
      },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // If assigned_station is provided, verify it exists in locations table
  const stationToAssign =
    role === "location_operator" && typeof assigned_station === "string" && assigned_station.trim()
      ? assigned_station.trim()
      : null;

  if (stationToAssign) {
    const { data: loc } = await admin
      .from("locations")
      .select("code")
      .eq("code", stationToAssign)
      .maybeSingle();

    if (!loc) {
      return NextResponse.json(
        {
          error: `Station '${stationToAssign}' does not exist in locations table.`,
          code: "BAD_REQUEST",
          field: "assigned_station",
        },
        { status: 400 }
      );
    }
  }

  // 1. Create Auth User
  const { data: newUser, error: createError } =
    await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
    });

  if (createError || !newUser?.user) {
    return NextResponse.json(
      {
        error: createError?.message || "Failed to create user account.",
        code: "AUTH_ERROR",
      },
      { status: 400 }
    );
  }

  // 2. Insert into user_profiles with rollback on failure
  const { error: profileError } = await admin.from("user_profiles").insert({
    id: newUser.user.id,
    role,
    assigned_station: stationToAssign,
  });

  if (profileError) {
    // Compensating rollback: delete created auth user
    await admin.auth.admin.deleteUser(newUser.user.id);
    return NextResponse.json(
      {
        error: `Failed to create profile: ${profileError.message}. User was rolled back.`,
        code: "PROFILE_ERROR",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      user: {
        id: newUser.user.id,
        email: newUser.user.email,
        role,
        assigned_station: stationToAssign,
      },
    },
    { status: 201 }
  );
}

/**
 * DELETE /api/admin/users
 * Removes a staff/volunteer account.
 * Deletes user_profiles record and Supabase Auth account.
 * Restricted to Super Admins.
 */
export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // Verify caller is super_admin
  const { data: callerProfile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (callerProfile?.role !== "super_admin") {
    return NextResponse.json(
      { error: "Forbidden: Super Admin access required", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  let targetId = searchParams.get("id") || searchParams.get("user_id");

  if (!targetId) {
    try {
      const body = await request.json();
      targetId = body?.id || body?.user_id;
    } catch {
      // Body not provided or not JSON
    }
  }

  if (!targetId || typeof targetId !== "string") {
    return NextResponse.json(
      { error: "Target User ID is required.", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  // Prevent super admin from deleting their own active session
  if (targetId === user.id) {
    return NextResponse.json(
      {
        error: "You cannot delete your own account while logged in.",
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // 1. Delete user_profiles row
  const { error: profileDeleteError } = await admin
    .from("user_profiles")
    .delete()
    .eq("id", targetId);

  if (profileDeleteError) {
    return NextResponse.json(
      {
        error: `Failed to remove user profile: ${profileDeleteError.message}`,
        code: "PROFILE_DELETE_ERROR",
      },
      { status: 500 }
    );
  }

  // 2. Delete Supabase auth user
  const { error: authDeleteError } = await admin.auth.admin.deleteUser(targetId);

  if (authDeleteError) {
    console.error("Warning: Failed to delete auth user:", authDeleteError.message);
  }

  return NextResponse.json({
    success: true,
    deleted_user_id: targetId,
    message: "User account removed successfully.",
  });
}

