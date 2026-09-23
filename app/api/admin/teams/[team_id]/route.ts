import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * PUT /api/admin/teams/[team_id]
 * Updates participant names and roll numbers for an existing team.
 * team_id, route, and current_stage are immutable via this endpoint.
 *
 * Auth: super_admin only (FR-011)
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
  request: NextRequest,
  { params }: { params: Promise<{ team_id: string }> }
) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data: team, error } = await supabase
    .from("teams")
    .select("*")
    .eq("team_id", decodedTeamId)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!team) {
    return NextResponse.json(
      { error: `Team '${decodedTeamId}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  return NextResponse.json({ team }, { status: 200 });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ team_id: string }> }
) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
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

  // Check team existence
  const { data: existingTeam, error: checkError } = await supabase
    .from("teams")
    .select("team_id")
    .eq("team_id", decodedTeamId)
    .maybeSingle();

  if (checkError) {
    return NextResponse.json({ error: checkError.message }, { status: 500 });
  }

  if (!existingTeam) {
    return NextResponse.json(
      { error: `Team '${decodedTeamId}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  // Prepare updates — ONLY participant names and roll numbers can be updated.
  // team_id, route, and current_stage are strictly ignored / immutable.
  const updates: Record<string, any> = {};

  if (body.participant_1_name !== undefined) {
    const val = String(body.participant_1_name).trim();
    if (!val) {
      return NextResponse.json(
        { error: "participant_1_name cannot be empty" },
        { status: 400 }
      );
    }
    updates.participant_1_name = val;
  }

  if (body.participant_1_roll !== undefined) {
    updates.participant_1_roll = body.participant_1_roll
      ? String(body.participant_1_roll).trim()
      : null;
  }

  if (body.participant_2_name !== undefined) {
    const val = String(body.participant_2_name).trim();
    if (!val) {
      return NextResponse.json(
        { error: "participant_2_name cannot be empty" },
        { status: 400 }
      );
    }
    updates.participant_2_name = val;
  }

  if (body.participant_2_roll !== undefined) {
    updates.participant_2_roll = body.participant_2_roll
      ? String(body.participant_2_roll).trim()
      : null;
  }

  if (body.participant_3_name !== undefined) {
    const val = String(body.participant_3_name).trim();
    if (!val) {
      return NextResponse.json(
        { error: "participant_3_name cannot be empty" },
        { status: 400 }
      );
    }
    updates.participant_3_name = val;
  }

  if (body.participant_3_roll !== undefined) {
    updates.participant_3_roll = body.participant_3_roll
      ? String(body.participant_3_roll).trim()
      : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid participant fields provided to update" },
      { status: 400 }
    );
  }

  updates.updated_at = new Date().toISOString();

  let updateClient = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      updateClient = createAdminClient();
    }
  } catch {
    updateClient = supabase;
  }

  const { data: updatedTeam, error: updateError } = await updateClient
    .from("teams")
    .update(updates)
    .eq("team_id", decodedTeamId)
    .select()
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ team: updatedTeam }, { status: 200 });
}
