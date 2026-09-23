import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/pavilion/resolve-flag
 * Marks an operational anomaly flag as resolved with mandatory resolution notes.
 * Accessible to Pavilion Operators and Super Admins.
 *
 * Requirements satisfied:
 *   - FR-043, FR-044: Anomaly resolution review
 *   - FR-049, FR-050: Immutable audit log entry
 */

async function authorizeOperatorOrAdmin(supabase: any) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (
    error ||
    !profile ||
    !["super_admin", "pavilion_operator"].includes(profile.role)
  ) {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: Super Admin or Pavilion Operator access required",
    };
  }

  return { authorized: true, user, role: profile.role };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeOperatorOrAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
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

  const { flag_id, resolution_notes } = body;

  if (!flag_id) {
    return NextResponse.json(
      { error: "flag_id is required", code: "MISSING_FLAG_ID" },
      { status: 400 }
    );
  }

  if (
    !resolution_notes ||
    typeof resolution_notes !== "string" ||
    resolution_notes.trim().length === 0
  ) {
    return NextResponse.json(
      {
        error: "Resolution notes are required to resolve an anomaly flag",
        code: "MISSING_RESOLUTION_NOTES",
      },
      { status: 400 }
    );
  }

  let client = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      client = createAdminClient();
    }
  } catch {
    client = supabase;
  }

  // 1. Fetch anomaly flag to ensure it exists
  const { data: flag, error: flagErr } = await client
    .from("anomaly_flags")
    .select("*")
    .eq("id", flag_id)
    .single();

  if (flagErr || !flag) {
    return NextResponse.json(
      { error: "Anomaly flag not found", code: "FLAG_NOT_FOUND" },
      { status: 404 }
    );
  }

  const now = new Date().toISOString();

  // 2. Update anomaly flag
  const { error: updateErr } = await client
    .from("anomaly_flags")
    .update({
      resolved: true,
      resolved_by: auth.user.id,
      resolved_at: now,
    })
    .eq("id", flag_id);

  if (updateErr) {
    return NextResponse.json(
      { error: `Failed to resolve anomaly flag: ${updateErr.message}` },
      { status: 500 }
    );
  }

  // 3. Insert audit log entry
  await client.from("audit_log").insert({
    actor_id: auth.user.id,
    action: "ANOMALY_RESOLVED",
    team_id: flag.team_id,
    old_state: { resolved: flag.resolved },
    new_state: { resolved: true, resolved_at: now },
    metadata: {
      flag_id,
      anomaly_type: flag.anomaly_type,
      resolution_notes: resolution_notes.trim(),
    },
  });

  return NextResponse.json(
    { success: true, flag_id, message: "Anomaly flag resolved successfully" },
    { status: 200 }
  );
}
