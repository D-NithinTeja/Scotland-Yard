import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { computeTeamStatus } from "@/lib/teams/getTeamStatus";

/**
 * POST /api/teams/lookup
 * Retrieves team identity and full current status across all 6 locations,
 * pending remedial assignments, and stage state.
 *
 * Requirements satisfied:
 *   - FR-016: Location Operator enters Team ID to retrieve identity and current status
 *   - FR-017: Display participant names and roll numbers for identity verification
 *   - FR-025: Pending remedial visible on team record everywhere team is searched
 *   - FR-028: Pavilion Operator enters Team ID to retrieve complete digital progress
 *   - FR-029: Pavilion displays all location statuses, remedial status, and stage progression state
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

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  const teamId = body?.team_id?.trim()?.toUpperCase();

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  // 1. Fetch team identity
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError) {
    return NextResponse.json(
      { error: teamError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (!team) {
    return NextResponse.json(
      { error: `Team '${teamId}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  // 2. Fetch operational history in parallel
  const [completionsRes, remedialsRes, transitionsRes] = await Promise.all([
    supabase
      .from("location_completions")
      .select("location_code, completion_type, completed_at")
      .eq("team_id", teamId),
    supabase
      .from("remedial_assignments")
      .select("id, failed_location, remedial_location, status, assigned_at")
      .eq("team_id", teamId)
      .eq("status", "PENDING"),
    supabase
      .from("stage_transitions")
      .select("stage_number, transitioned_at, operator_id")
      .eq("team_id", teamId)
      .order("stage_number", { ascending: true }),
  ]);

  if (completionsRes.error) {
    return NextResponse.json(
      { error: completionsRes.error.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (remedialsRes.error) {
    return NextResponse.json(
      { error: remedialsRes.error.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (transitionsRes.error) {
    return NextResponse.json(
      { error: transitionsRes.error.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  // 2. Compute derived state
  const result = computeTeamStatus(
    team,
    completionsRes.data || [],
    remedialsRes.data || [],
    transitionsRes.data || []
  );

  return NextResponse.json(result, { status: 200 });
}
