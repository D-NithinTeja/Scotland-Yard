import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";

/**
 * POST /api/location/switch-station
 * Allows an operator or super admin to switch their active station dynamically.
 * Updates user_profiles.assigned_station and writes an audit log entry.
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
      { error: "Forbidden: Station switching requires Location Operator or Super Admin access", code: "FORBIDDEN" },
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

  const targetStation = body?.station?.trim()?.toUpperCase() as LocationCode;

  if (!targetStation || !ALL_LOCATIONS.includes(targetStation)) {
    return NextResponse.json(
      {
        error: `Invalid station code '${targetStation}'. Must be one of: ${ALL_LOCATIONS.join(", ")}`,
        code: "INVALID_STATION",
      },
      { status: 400 }
    );
  }

  const previousStation = profile.assigned_station;

  // Use admin client if configured to bypass RLS, or fallback to user client
  let dbClient = supabase;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      dbClient = createAdminClient();
    } catch {
      dbClient = supabase;
    }
  }

  // 1. Update assigned station
  const { error: updateError } = await dbClient
    .from("user_profiles")
    .update({ assigned_station: targetStation })
    .eq("id", user.id);

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  // 2. Append audit log entry
  await dbClient.from("audit_log").insert({
    actor_id: user.id,
    action: "STATION_SWITCH",
    location_code: targetStation,
    metadata: {
      previous_station: previousStation,
      new_station: targetStation,
      timestamp: new Date().toISOString(),
    },
  });

  return NextResponse.json({
    success: true,
    station: targetStation,
    station_name: LOCATION_NAMES[targetStation] || targetStation,
  });
}
