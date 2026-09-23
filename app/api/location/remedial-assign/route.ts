import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assignRemedial } from "@/lib/remedial/assignRemedial";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";

/**
 * POST /api/location/remedial-assign
 * Records a remedial assignment for a team using the database mapping table
 * after 3 FAIL game attempts at a Stage 2 or Stage 3 location.
 *
 * Requirements satisfied:
 *   - FR-023: Remedial task automatically assigned from mapping table upon 3rd failure
 *   - FR-024: Stage 2/3 failure maps to previous stage; Stage 1 has no remedial task
 *   - FR-036 / FR-053: State transition validation & database integrity
 *   - FR-049 / FR-051: Immutable audit_log entry
 *   - RULE-004: Remedial assignment required to visit remedial location
 *   - RULE-013: 3 FAIL attempts at Stage 2 or 3 trigger remedial assignment
 *   - RULE-014: Stage 1 failures do not receive remedial tasks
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
          error: "location_code is required for Super Admin remedial assignment",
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

  // 5. Execute assignRemedial
  const response = await assignRemedial(supabase, {
    teamId,
    station: stationCode,
    operatorId: user.id,
  });

  if (response.error) {
    return NextResponse.json(
      { error: response.error, code: response.code || "ERROR" },
      { status: response.status }
    );
  }

  return NextResponse.json(response.data, { status: response.status });
}
