import { toIST } from "@/lib/utils/time";
import {
  type LocationCode,
  ROUTE_STAGE_LOCATIONS,
} from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";

export interface AssignRemedialParams {
  teamId: string;
  station: LocationCode;
  operatorId: string;
}

export interface RemedialAssignmentResult {
  assignment_id: string;
  remedial_location: LocationCode;
  remedial_location_name: string;
  assigned_at_ist: string;
}

export interface AssignRemedialResponse {
  data: RemedialAssignmentResult | null;
  error?: string;
  code?: string;
  status: number;
}

export const REMEDIAL_STATIC_MAPPINGS: Record<
  "WHITE" | "MILK" | "DARK",
  Record<string, LocationCode>
> = {
  WHITE: {
    B1: "A1",
    B2: "A2",
    C1: "B1",
    C2: "B2",
  },
  MILK: {
    C1: "B1",
    C2: "B2",
    A1: "C1",
    A2: "C2",
  },
  DARK: {
    A1: "C1",
    A2: "C2",
    B1: "A1",
    B2: "A2",
  },
};

function normalizeRoute(route: string): "WHITE" | "MILK" | "DARK" | null {
  const upper = route?.toUpperCase();
  if (upper === "WHITE" || upper === "W") return "WHITE";
  if (upper === "MILK" || upper === "M") return "MILK";
  if (upper === "DARK" || upper === "D") return "DARK";
  return null;
}

/**
 * Assigns a remedial location to a team after 3 FAIL game attempts at Stage 2 or 3.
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
export async function assignRemedial(
  supabase: any,
  { teamId, station, operatorId }: AssignRemedialParams
): Promise<AssignRemedialResponse> {
  // 1. Fetch team
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("team_id, route, current_stage, finished_at")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError) {
    return {
      data: null,
      error: teamError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  if (!team) {
    return {
      data: null,
      error: `Team '${teamId}' not found`,
      code: "TEAM_NOT_FOUND",
      status: 404,
    };
  }

  if (team.finished_at) {
    return {
      data: null,
      error: "Team has already finished the event",
      code: "EVENT_FINISHED",
      status: 400,
    };
  }

  const normRoute = normalizeRoute(team.route);
  if (!normRoute) {
    return {
      data: null,
      error: `Invalid route '${team.route}' for team '${teamId}'`,
      code: "INVALID_ROUTE",
      status: 400,
    };
  }

  // 2. Determine stage of this location from route_stages
  const stage1Locs = ROUTE_STAGE_LOCATIONS[normRoute]?.[1] || [];
  const stage2Locs = ROUTE_STAGE_LOCATIONS[normRoute]?.[2] || [];
  const stage3Locs = ROUTE_STAGE_LOCATIONS[normRoute]?.[3] || [];

  let stationStage: number | null = null;
  if (stage1Locs.includes(station)) stationStage = 1;
  else if (stage2Locs.includes(station)) stationStage = 2;
  else if (stage3Locs.includes(station)) stationStage = 3;

  if (stationStage === null) {
    return {
      data: null,
      error: `Location '${station}' is not part of route ${normRoute}`,
      code: "INVALID_STATION_FOR_ROUTE",
      status: 400,
    };
  }

  // If stage = 1: return 400 "No remedial for Stage 1" (Stage 1 failures = re-queue)
  if (stationStage === 1) {
    return {
      data: null,
      error: "No remedial for Stage 1",
      code: "STAGE_1_NO_REMEDIAL",
      status: 400,
    };
  }

  // 3. Check if PENDING assignment already exists for this team and failed_location (idempotent)
  const { data: existingAssignment, error: existingError } = await supabase
    .from("remedial_assignments")
    .select("id, remedial_location, assigned_at")
    .eq("team_id", teamId)
    .eq("failed_location", station)
    .eq("status", "PENDING")
    .maybeSingle();

  if (existingError) {
    return {
      data: null,
      error: existingError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  if (existingAssignment) {
    const remLoc = existingAssignment.remedial_location as LocationCode;
    return {
      data: {
        assignment_id: existingAssignment.id,
        remedial_location: remLoc,
        remedial_location_name: LOCATION_NAMES[remLoc] || remLoc,
        assigned_at_ist: toIST(existingAssignment.assigned_at),
      },
      status: 200,
    };
  }

  // 4. Verify at least 3 FAIL game_attempts exist for team+station (current visit)
  const { count: failCount, error: countError } = await supabase
    .from("game_attempts")
    .select("id", { count: "exact", head: true })
    .eq("team_id", teamId)
    .eq("location_code", station)
    .eq("result", "FAIL");

  if (countError) {
    return {
      data: null,
      error: countError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  if ((failCount ?? 0) < 3) {
    return {
      data: null,
      error: `At least 3 FAIL attempts required before remedial assignment (found ${failCount ?? 0})`,
      code: "INSUFFICIENT_FAIL_ATTEMPTS",
      status: 400,
    };
  }

  // 5. Lookup remedial_location from remedial_mappings
  let remedialLocation: LocationCode | null = null;

  const { data: mappingData } = await supabase
    .from("remedial_mappings")
    .select("remedial_location")
    .eq("route", normRoute)
    .eq("failed_location", station)
    .maybeSingle();

  if (mappingData?.remedial_location) {
    remedialLocation = mappingData.remedial_location as LocationCode;
  } else {
    // Static fallback lookup
    remedialLocation = REMEDIAL_STATIC_MAPPINGS[normRoute]?.[station] || null;
  }

  if (!remedialLocation) {
    return {
      data: null,
      error: `No remedial mapping configured for route ${normRoute} at ${station}`,
      code: "NO_MAPPING_FOUND",
      status: 400,
    };
  }

  // 6. Insert into remedial_assignments
  const serverTime = new Date().toISOString();
  const { data: newAssignment, error: insertError } = await supabase
    .from("remedial_assignments")
    .insert({
      team_id: teamId,
      failed_location: station,
      remedial_location: remedialLocation,
      status: "PENDING",
      assigned_by: operatorId,
    })
    .select("id, assigned_at")
    .single();

  if (insertError) {
    // Check if unique constraint conflict (race condition between concurrent calls)
    if (insertError.code === "23505" || insertError.message?.includes("unique")) {
      const { data: raceAssignment } = await supabase
        .from("remedial_assignments")
        .select("id, remedial_location, assigned_at")
        .eq("team_id", teamId)
        .eq("failed_location", station)
        .eq("status", "PENDING")
        .maybeSingle();

      if (raceAssignment) {
        const remLoc = raceAssignment.remedial_location as LocationCode;
        return {
          data: {
            assignment_id: raceAssignment.id,
            remedial_location: remLoc,
            remedial_location_name: LOCATION_NAMES[remLoc] || remLoc,
            assigned_at_ist: toIST(raceAssignment.assigned_at),
          },
          status: 200,
        };
      }
    }

    return {
      data: null,
      error: insertError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  const assignedAtUtc = newAssignment.assigned_at || serverTime;

  // 7. Insert audit_log: action='REMEDIAL_ASSIGNED'
  await supabase.from("audit_log").insert({
    actor_id: operatorId,
    action: "REMEDIAL_ASSIGNED",
    team_id: teamId,
    location_code: station,
    new_state: {
      assignment_id: newAssignment.id,
      failed_location: station,
      remedial_location: remedialLocation,
      status: "PENDING",
    },
    metadata: {
      route: normRoute,
      stage: stationStage,
    },
    created_at: assignedAtUtc,
  });

  return {
    data: {
      assignment_id: newAssignment.id,
      remedial_location: remedialLocation,
      remedial_location_name:
        LOCATION_NAMES[remedialLocation] || remedialLocation,
      assigned_at_ist: toIST(assignedAtUtc),
    },
    status: 201,
  };
}
