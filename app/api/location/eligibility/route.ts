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

  // 2. Parse and validate body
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

  const requestedStation = (body?.location_code?.trim()?.toUpperCase() as LocationCode) || null;

  // 3. Concurrently fetch operator profile and eligibility data in parallel
  const profilePromise = supabase
    .from("user_profiles")
    .select("role, assigned_station")
    .eq("id", user.id)
    .single();

  const eligibilityPromise =
    requestedStation && ALL_LOCATIONS.includes(requestedStation)
      ? fetchAndCheckEligibility(supabase, teamId, requestedStation)
      : null;

  const [profileRes, preloadedEligibility] = await Promise.all([
    profilePromise,
    eligibilityPromise || Promise.resolve(null),
  ]);

  const profile = profileRes.data;

  if (profileRes.error || !profile) {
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

  // 4. Derive authoritative station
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
    stationCode = requestedStation || (profile.assigned_station as LocationCode) || null;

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

  // 5. Use preloaded eligibility if available and matching stationCode, otherwise evaluate
  let eligibilityResult;
  let eligibilityError;

  if (preloadedEligibility && stationCode === requestedStation) {
    eligibilityResult = preloadedEligibility.result;
    eligibilityError = preloadedEligibility.error;
  } else {
    const { result, error } = await fetchAndCheckEligibility(
      supabase,
      teamId,
      stationCode
    );
    eligibilityResult = result;
    eligibilityError = error;
  }

  if (eligibilityError) {
    return NextResponse.json(
      { error: eligibilityError, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(eligibilityResult, { status: 200 });
}
