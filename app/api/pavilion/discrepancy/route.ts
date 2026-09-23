import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toIST } from "@/lib/utils/time";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";

export const VALID_DISCREPANCY_TYPES = [
  "DB_COMPLETE_STICKER_MISSING",
  "STICKER_PRESENT_DB_INCOMPLETE",
] as const;

export type DiscrepancyType = (typeof VALID_DISCREPANCY_TYPES)[number];

/**
 * POST /api/pavilion/discrepancy
 * Logs a physical route card vs digital database discrepancy as an anomaly flag
 * and records an immutable entry in the audit log.
 *
 * Requirements satisfied:
 *   - FR-031: Pavilion Operator inspects physical cards vs DB and logs discrepancies
 *   - FR-035: Card discrepancies are surfaced to Super Admins as anomaly flags
 *   - FR-049: Audit log records administrative actions and discrepancy flags
 *   - RULE-017: Discrepancy types: 'DB_COMPLETE_STICKER_MISSING' or 'STICKER_PRESENT_DB_INCOMPLETE'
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

  // 2. Authorize role: pavilion_operator or super_admin
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "pavilion_operator" && profile?.role !== "super_admin") {
    return NextResponse.json(
      {
        error: "Forbidden: Pavilion Operator or Super Admin access required",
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
  const locationCode = body?.location_code?.trim()?.toUpperCase() as LocationCode;
  const discrepancyType = body?.discrepancy_type?.trim() as DiscrepancyType;
  const notes = body?.notes?.trim();

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (!locationCode || !ALL_LOCATIONS.includes(locationCode)) {
    return NextResponse.json(
      {
        error: `Invalid location_code. Must be one of: ${ALL_LOCATIONS.join(", ")}`,
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  if (
    !discrepancyType ||
    !VALID_DISCREPANCY_TYPES.includes(discrepancyType)
  ) {
    return NextResponse.json(
      {
        error: `Invalid discrepancy_type. Must be one of: ${VALID_DISCREPANCY_TYPES.join(
          ", "
        )}`,
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  // 4. Verify team exists in database
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("team_id")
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

  // 5. Insert anomaly flag
  const description = notes
    ? `Discrepancy at ${locationCode} (${discrepancyType}): ${notes}`
    : `Discrepancy at ${locationCode} (${discrepancyType})`;

  const { data: flag, error: flagError } = await supabase
    .from("anomaly_flags")
    .insert({
      team_id: teamId,
      anomaly_type: discrepancyType,
      description,
      resolved: false,
    })
    .select("id, detected_at")
    .single();

  if (flagError) {
    return NextResponse.json(
      { error: flagError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  // 6. Insert immutable audit log entry
  const { error: auditError } = await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "LOG_DISCREPANCY",
    team_id: teamId,
    location_code: locationCode,
    new_state: {
      anomaly_flag_id: flag.id,
      anomaly_type: discrepancyType,
      resolved: false,
    },
    metadata: {
      discrepancy_type: discrepancyType,
      notes: notes || null,
    },
  });

  if (auditError) {
    return NextResponse.json(
      { error: auditError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      flag_id: flag.id,
      logged_at_ist: toIST(flag.detected_at),
    },
    { status: 201 }
  );
}
