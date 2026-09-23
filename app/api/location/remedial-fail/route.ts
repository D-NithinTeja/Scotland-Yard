import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";

/**
 * POST /api/location/remedial-fail
 * Marks a remedial assignment as FAILED_BACK_TO_QUEUE when 3 attempts at the remedial location all fail.
 *
 * Requirements satisfied:
 *   - FR-026: Failed remedial task sends team back to original station queue; no nested remedial (RULE-019)
 *   - FR-049 / FR-051: Immutable audit log entry
 *   - RULE-019: Remedial tasks do not generate nested remedial tasks
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  // 1. Authenticate user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // 2. Authorize role: location_operator or super_admin
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("role, assigned_station")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return NextResponse.json(
      { error: "User profile not found", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  if (profile.role !== "location_operator" && profile.role !== "super_admin") {
    return NextResponse.json(
      {
        error: "Forbidden: Location Operator or Super Admin access required",
        code: "FORBIDDEN",
      },
      { status: 403 }
    );
  }

  // 3. Parse and validate body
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

  // 4. Derive station: from assigned_station, or override for Super Admin
  let stationCode: LocationCode | null = null;

  if (profile.role === "location_operator") {
    stationCode = (profile.assigned_station as LocationCode) || null;
    if (!stationCode) {
      return NextResponse.json(
        {
          error: "Location Operator has no assigned station configured",
          code: "NO_STATION",
        },
        { status: 400 }
      );
    }
  } else if (profile.role === "super_admin") {
    const requestedStation =
      body?.location_code?.trim()?.toUpperCase() || profile.assigned_station;
    stationCode = (requestedStation as LocationCode) || null;

    if (!stationCode) {
      return NextResponse.json(
        {
          error: "location_code is required for Super Admin remedial fail recording",
          code: "BAD_REQUEST",
        },
        { status: 400 }
      );
    }
  }

  if (!stationCode || !ALL_LOCATIONS.includes(stationCode)) {
    return NextResponse.json(
      {
        error: `Invalid station code. Must be one of: ${ALL_LOCATIONS.join(", ")}`,
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  // 5. Find PENDING remedial assignment where remedial_location = stationCode and team_id = teamId
  const { data: assignment, error: assignmentError } = await supabase
    .from("remedial_assignments")
    .select("id, failed_location, remedial_location")
    .eq("team_id", teamId)
    .eq("remedial_location", stationCode)
    .eq("status", "PENDING")
    .maybeSingle();

  if (assignmentError) {
    return NextResponse.json(
      { error: assignmentError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (!assignment) {
    return NextResponse.json(
      {
        error: `No pending remedial assignment found for team '${teamId}' at station '${stationCode}'`,
        code: "NO_PENDING_REMEDIAL",
      },
      { status: 400 }
    );
  }

  const serverTime = new Date().toISOString();

  // 6. UPDATE remedial_assignments SET status='FAILED_BACK_TO_QUEUE'
  const { error: updateError } = await supabase
    .from("remedial_assignments")
    .update({
      status: "FAILED_BACK_TO_QUEUE",
      completed_at: serverTime,
      completed_by: user.id,
    })
    .eq("id", assignment.id);

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  // 7. INSERT audit_log: action='REMEDIAL_FAILED_BACK_TO_QUEUE'
  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "REMEDIAL_FAILED_BACK_TO_QUEUE",
    team_id: teamId,
    location_code: stationCode,
    new_state: {
      assignment_id: assignment.id,
      status: "FAILED_BACK_TO_QUEUE",
    },
    metadata: {
      failed_location: assignment.failed_location,
      remedial_location: stationCode,
      no_nested_remedial: true,
    },
    created_at: serverTime,
  });

  return NextResponse.json(
    {
      updated: true,
      failed_location: assignment.failed_location,
      remedial_location: assignment.remedial_location,
    },
    { status: 200 }
  );
}
