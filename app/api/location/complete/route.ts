import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  recordLocationCompletion,
  type CompletionType,
} from "@/lib/completions/recordCompletion";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";

const VALID_COMPLETION_TYPES: CompletionType[] = ["NORMAL", "REMEDIAL"];

/**
 * POST /api/location/complete
 * Atomically records a location completion (NORMAL or REMEDIAL),
 * updates stage progression if both stage locations are now done,
 * and writes an immutable audit entry — idempotent against duplicate calls.
 *
 * Requirements satisfied:
 *   - FR-022: Successful game attempt records a location completion with timestamp, location, and operator identity
 *   - FR-027 / FR-055 / FR-056: Stage advancement when both stage locations complete
 *   - FR-036 / FR-053: Controlled state transitions and database constraints
 *   - FR-039 / RULE-005: Idempotency against duplicate calls (returns was_duplicate: true)
 *   - FR-049 / FR-051: Immutable audit_log entry on completion
 *   - FR-058 / RULE-010: Server-generated timestamps
 *   - RULE-007 / RULE-012 / RULE-016: Strict completion and remedial rules enforcement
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
  const rawType = (body?.completion_type || "NORMAL")?.trim()?.toUpperCase() as CompletionType;

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (!VALID_COMPLETION_TYPES.includes(rawType)) {
    return NextResponse.json(
      {
        error: "completion_type must be either 'NORMAL' or 'REMEDIAL'",
        code: "BAD_REQUEST",
      },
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
          error: "location_code is required for Super Admin completion recording",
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

  // 5. Record completion
  const response = await recordLocationCompletion(supabase, {
    teamId,
    station: stationCode,
    completionType: rawType,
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
