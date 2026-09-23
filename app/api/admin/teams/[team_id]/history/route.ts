import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIST } from "@/lib/utils/time";

/**
 * GET /api/admin/teams/[team_id]/history
 * Retrieves the complete chronological audit log timeline for a specified team.
 *
 * Requirements satisfied:
 *   - FR-042: Complete event history inspectable by Super Admins
 *   - FR-049, FR-051: Comprehensive audit trail
 *   - FR-059: IST timestamp formatting
 */

async function authorizeSuperAdmin(supabase: any) {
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

  if (error || !profile || profile.role !== "super_admin") {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: Super Admin access required",
    };
  }

  return { authorized: true, user };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ team_id: string }> }
) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).toUpperCase();

  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let client = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      client = createAdminClient();
    }
  } catch {
    client = supabase;
  }

  const { data: events, error } = await client
    .from("audit_log")
    .select("id, actor_id, action, team_id, location_code, old_state, new_state, metadata, created_at")
    .eq("team_id", decodedTeamId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const formattedEvents = (events || []).map((e: any) => ({
    id: e.id,
    actor_id: e.actor_id,
    action: e.action,
    team_id: e.team_id,
    location_code: e.location_code,
    old_state: e.old_state,
    new_state: e.new_state,
    metadata: e.metadata,
    created_at: e.created_at,
    created_at_ist: toIST(e.created_at),
  }));

  return NextResponse.json({ events: formattedEvents }, { status: 200 });
}
