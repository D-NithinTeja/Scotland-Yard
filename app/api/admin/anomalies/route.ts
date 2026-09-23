import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIST } from "@/lib/utils/time";

/**
 * GET /api/admin/anomalies
 * Retrieves all anomaly flags with resolution status and IST timestamps.
 *
 * Requirements satisfied:
 *   - FR-043, FR-044: Surfacing anomaly flags for review
 *   - FR-059: IST timestamp formatting
 */

async function authorizeAdminOrOperator(supabase: any) {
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

  return { authorized: true, user };
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeAdminOrOperator(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const resolvedParam = searchParams.get("resolved");

  let client = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      client = createAdminClient();
    }
  } catch {
    client = supabase;
  }

  let query = client
    .from("anomaly_flags")
    .select("id, team_id, anomaly_type, description, detected_at, resolved, resolved_by, resolved_at")
    .order("detected_at", { ascending: false });

  if (resolvedParam === "false") {
    query = query.eq("resolved", false);
  } else if (resolvedParam === "true") {
    query = query.eq("resolved", true);
  }

  const { data: flags, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const formattedFlags = (flags || []).map((f: any) => ({
    id: f.id,
    team_id: f.team_id,
    anomaly_type: f.anomaly_type,
    description: f.description,
    detected_at: f.detected_at,
    detected_at_ist: toIST(f.detected_at),
    resolved: f.resolved,
    resolved_by: f.resolved_by,
    resolved_at: f.resolved_at,
    resolved_at_ist: f.resolved_at ? toIST(f.resolved_at) : null,
  }));

  return NextResponse.json({ flags: formattedFlags }, { status: 200 });
}
