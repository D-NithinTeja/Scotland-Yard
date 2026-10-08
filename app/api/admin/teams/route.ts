import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateTeam } from "@/lib/teams/validateTeam";

/**
 * GET /api/admin/teams
 * Fetches all teams with optional route filtering.
 *
 * POST /api/admin/teams
 * Creates a new team with full validation according to domain rules:
 * - team_id format ^[WMD][0-9]{3}$ (RULE-001)
 * - route derived from team_id prefix (RULE-002)
 * - all 3 participant names required (FR-012, FR-013)
 * - current_stage initialized to 1
 * - returns 409 on duplicate team_id, 400 on validation error
 * - Auth: super_admin only (FR-011)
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

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const routeFilter = searchParams.get("route")?.trim()?.toUpperCase();

  let query = supabase
    .from("teams")
    .select(
      "team_id, team_name, captain_phone, captain_email, route, current_stage, finished_at, participant_1_name, participant_1_roll, participant_2_name, participant_2_roll, participant_3_name, participant_3_roll, created_at, updated_at"
    )
    .order("team_id", { ascending: true });

  if (routeFilter && ["WHITE", "MILK", "DARK"].includes(routeFilter)) {
    query = query.eq("route", routeFilter);
  }

  const { data: teams, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ teams: teams || [] }, { status: 200 });
}

export async function POST(request: NextRequest) {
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

  // 1. Validate team input
  const validation = validateTeam(body);
  if (!validation.valid || !validation.team) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        errors: validation.errors,
      },
      { status: 400 }
    );
  }

  const teamData = validation.team;

  // 2. Check for duplicate team_id
  const { data: existingTeam, error: checkError } = await supabase
    .from("teams")
    .select("team_id")
    .eq("team_id", teamData.team_id)
    .maybeSingle();

  if (checkError) {
    return NextResponse.json({ error: checkError.message }, { status: 500 });
  }

  if (existingTeam) {
    return NextResponse.json(
      {
        error: `Team with ID '${teamData.team_id}' already exists`,
        code: "DUPLICATE_TEAM_ID",
      },
      { status: 409 }
    );
  }

  // 3. Insert team
  // Use createAdminClient if available in production environment, or fallback to current supabase client
  let insertClient = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      insertClient = createAdminClient();
    }
  } catch {
    insertClient = supabase;
  }

  const { data: insertedTeam, error: insertError } = await insertClient
    .from("teams")
    .insert({
      team_id: teamData.team_id,
      team_name: teamData.team_name,
      captain_phone: teamData.captain_phone,
      captain_email: teamData.captain_email,
      route: teamData.route,
      current_stage: 1,
      participant_1_name: teamData.participant_1_name,
      participant_1_roll: teamData.participant_1_roll,
      participant_2_name: teamData.participant_2_name,
      participant_2_roll: teamData.participant_2_roll,
      participant_3_name: teamData.participant_3_name,
      participant_3_roll: teamData.participant_3_roll,
    })
    .select()
    .single();

  if (insertError) {
    if (insertError.code === "23505" || insertError.message?.includes("duplicate")) {
      return NextResponse.json(
        {
          error: `Team with ID '${teamData.team_id}' already exists`,
          code: "DUPLICATE_TEAM_ID",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({ team: insertedTeam }, { status: 201 });
}
