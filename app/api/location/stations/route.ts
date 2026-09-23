import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";

/**
 * GET /api/location/stations
 * Returns the list of all available stations and the current user's active assigned station.
 */
export async function GET() {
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
      { error: "Forbidden", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const stations = ALL_LOCATIONS.map((code) => ({
    code,
    name: LOCATION_NAMES[code] || code,
  }));

  return NextResponse.json({
    stations,
    current_station: profile.assigned_station as LocationCode | null,
    current_station_name: profile.assigned_station
      ? LOCATION_NAMES[profile.assigned_station as LocationCode] || profile.assigned_station
      : null,
  });
}
