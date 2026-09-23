import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAndCheckEligibility } from "@/lib/eligibility/checkEligibility";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";

/**
 * POST /api/location/eligibility
 * Determines whether a team is authorized to play at the calling Location Operator's
 * assigned station, or a specified station for Super Admin overrides.
 *
 * Requirements satisfied:
 *   - FR-018: Determine whether team is authorized to play at current location
 *   - FR-019: Operator sees specific reason; participant sees "Wrong Location"
 *   - FR-020: Pending remedial displayed prominently but does not block other eligible locations
 *   - FR-036 / FR-039: Controlled state transitions enforced at backend layer
 *   - FR-040: Remedial status tracked per location; does not block other eligible locations
 *   - RULE-003: Cannot play outside current stage except via remedial assignment
 *   - RULE-004: Remedial location only accessible when explicitly assigned (PENDING)
 *   - RULE-005: Location cannot have multiple NORMAL completions per team
 *   - RULE-015: Pending remedial for location X does not block location Y in same stage
 *
 * READ-ONLY: Performs no database mutations.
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

  // 4. Derive station: from auth_station() / profile, or override for Super Admin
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
          error: "location_code is required for Super Admin eligibility checks",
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

  // 5. Execute eligibility evaluation
  const { result, error } = await fetchAndCheckEligibility(
    supabase,
    teamId,
    stationCode
  );

  if (error) {
    return NextResponse.json(
      { error, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(result, { status: 200 });
}
