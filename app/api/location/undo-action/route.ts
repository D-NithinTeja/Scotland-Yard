import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_LOCATIONS, type LocationCode, ROUTE_STAGE_LOCATIONS } from "@/lib/teams/getTeamStatus";

/**
 * POST /api/location/undo-action
 * Allows operators to undo or correct an accidental action (PASS or FAIL)
 * with an audit trail, without requiring manual database modification.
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

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role, assigned_station")
    .eq("id", user.id)
    .single();

  if (!profile || (profile.role !== "location_operator" && profile.role !== "super_admin")) {
    return NextResponse.json(
      { error: "Forbidden: Location Operator or Super Admin access required", code: "FORBIDDEN" },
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

  const teamId = body?.team_id?.trim()?.toUpperCase();
  const actionToUndo = body?.action_to_undo?.trim()?.toUpperCase();
  const reason = body?.reason?.trim() || "Operator accidental action correction";

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (actionToUndo !== "PASS" && actionToUndo !== "FAIL") {
    return NextResponse.json(
      { error: "action_to_undo must be 'PASS' or 'FAIL'", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  let stationCode: LocationCode | null =
    profile.role === "location_operator"
      ? (profile.assigned_station as LocationCode)
      : (body?.station as LocationCode) || (profile.assigned_station as LocationCode);

  if (!stationCode || !ALL_LOCATIONS.includes(stationCode)) {
    return NextResponse.json(
      { error: "Valid station assignment required to undo action", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  let dbClient = supabase;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      dbClient = createAdminClient();
    } catch {
      dbClient = supabase;
    }
  }

  // 1. Verify team exists
  const { data: team, error: teamError } = await dbClient
    .from("teams")
    .select("team_id, route, current_stage, finished_at")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError || !team) {
    return NextResponse.json(
      { error: `Team '${teamId}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  if (actionToUndo === "PASS") {
    // 2a. Revert PASS action
    // Check if completion exists
    const { data: completion } = await dbClient
      .from("location_completions")
      .select("id, completion_type")
      .eq("team_id", teamId)
      .eq("location_code", stationCode)
      .maybeSingle();

    if (completion) {
      if (completion.completion_type === "REMEDIAL") {
        // Revert remedial assignment back to PENDING
        await dbClient
          .from("remedial_assignments")
          .update({
            status: "PENDING",
            completed_at: null,
            completed_by: null,
          })
          .eq("team_id", teamId)
          .eq("remedial_location", stationCode);
      } else if (completion.completion_type === "NORMAL") {
        // Check if current_stage was advanced because of this completion
        const normRoute =
          team.route === "W"
            ? "WHITE"
            : team.route === "M"
            ? "MILK"
            : team.route === "D"
            ? "DARK"
            : team.route;

        // Check which stage stationCode belongs to
        let stationStage: number | null = null;
        for (let s = 1; s <= 3; s++) {
          const locs = ROUTE_STAGE_LOCATIONS[normRoute]?.[s] || [];
          if (locs.includes(stationCode)) {
            stationStage = s;
            break;
          }
        }

        // If team.current_stage is ahead of stationStage, revert stage
        if (stationStage !== null && team.current_stage > stationStage) {
          await dbClient
            .from("teams")
            .update({ current_stage: stationStage })
            .eq("team_id", teamId);

          // Clean up latest stage_transition for this stage
          await dbClient
            .from("stage_transitions")
            .delete()
            .eq("team_id", teamId)
            .eq("from_stage", stationStage);
        }
      }

      // Delete the completion record
      await dbClient
        .from("location_completions")
        .delete()
        .eq("id", completion.id);
    }

    // Delete latest PASS attempt if one was recorded
    const { data: latestPassAttempt } = await dbClient
      .from("game_attempts")
      .select("id")
      .eq("team_id", teamId)
      .eq("location_code", stationCode)
      .eq("result", "PASS")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestPassAttempt) {
      await dbClient
        .from("game_attempts")
        .delete()
        .eq("id", latestPassAttempt.id);
    }

    // Write audit log
    await dbClient.from("audit_log").insert({
      actor_id: user.id,
      action: "OVERRIDE_PASS",
      team_id: teamId,
      location_code: stationCode,
      new_state: { reverted_action: "PASS" },
      metadata: {
        reason,
        undone_at: new Date().toISOString(),
      },
    });

    return NextResponse.json({
      success: true,
      message: `PASS completion at ${stationCode} successfully undone for Team ${teamId}.`,
    });
  } else {
    // 2b. Revert FAIL action
    // Delete fail attempts recorded at this station
    await dbClient
      .from("game_attempts")
      .delete()
      .eq("team_id", teamId)
      .eq("location_code", stationCode)
      .eq("result", "FAIL");

    // Cancel / delete any pending remedial assignment created from this failure
    await dbClient
      .from("remedial_assignments")
      .delete()
      .eq("team_id", teamId)
      .eq("failed_location", stationCode)
      .eq("status", "PENDING");

    // Write audit log
    await dbClient.from("audit_log").insert({
      actor_id: user.id,
      action: "OVERRIDE_FAIL",
      team_id: teamId,
      location_code: stationCode,
      new_state: { reverted_action: "FAIL" },
      metadata: {
        reason,
        undone_at: new Date().toISOString(),
      },
    });

    return NextResponse.json({
      success: true,
      message: `FAIL records at ${stationCode} successfully undone for Team ${teamId}.`,
    });
  }
}
