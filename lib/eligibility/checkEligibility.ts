import {
  type LocationCode,
  type TeamIdentity,
  type PendingRemedial,
  type RawTeamRecord,
  type RawCompletionRecord,
  type RawRemedialRecord,
  ROUTE_STAGE_LOCATIONS,
  computeLocationStatuses,
} from "@/lib/teams/getTeamStatus";

export type EligibilityStatus =
  | "AUTHORIZED"
  | "AUTHORIZED_AS_REMEDIAL"
  | "NOT_AUTHORIZED";

export type IneligibilityReason =
  | "TEAM_NOT_FOUND"
  | "EVENT_FINISHED"
  | "WRONG_STAGE"
  | "PREVIOUS_STAGE_INCOMPLETE"
  | "ALREADY_COMPLETED";

export interface EligibilityResult {
  authorized: boolean;
  status: EligibilityStatus;
  reason?: IneligibilityReason | "REMEDIAL_VISIT";
  operator_message: string;
  participant_message: string;
  team: TeamIdentity | null;
  pending_remedials: PendingRemedial[];
  station: LocationCode;
}

export interface CheckEligibilityInput {
  team: RawTeamRecord | null;
  station: LocationCode;
  completions?: RawCompletionRecord[];
  remedialAssignments?: RawRemedialRecord[];
}

/**
 * Pure evaluation function that determines if a team is authorized to play at a station.
 *
 * Rules & Requirements satisfied:
 *   - FR-018: Determine whether team is authorized to play at current location
 *   - FR-019: Operator sees specific reason; participant sees "Wrong Location"
 *   - FR-020: Pending remedial displayed prominently but does not block other eligible locations
 *   - FR-036 / FR-039: Controlled state transitions enforced at backend layer
 *   - RULE-003: Cannot play outside current stage except via remedial assignment
 *   - RULE-004: Remedial location only accessible when explicitly assigned (PENDING)
 *   - RULE-005: Location cannot have multiple NORMAL completions per team
 *   - RULE-015: Pending remedial for location X does not block location Y in same stage
 */
export function checkEligibility({
  team,
  station,
  completions = [],
  remedialAssignments = [],
}: CheckEligibilityInput): EligibilityResult {
  // 1. Team exists?
  if (!team) {
    return {
      authorized: false,
      status: "NOT_AUTHORIZED",
      reason: "TEAM_NOT_FOUND",
      operator_message: "Team ID not found in system.",
      participant_message: "Team ID not found",
      team: null,
      pending_remedials: [],
      station,
    };
  }

  const { locations } = computeLocationStatuses(completions);

  const pending_remedials: PendingRemedial[] = remedialAssignments
    .filter((r) => r.status === "PENDING" || r.status === "FAILED_BACK_TO_QUEUE")
    .map((r) => ({
      id: r.id,
      failed_location: r.failed_location,
      remedial_location: r.remedial_location,
      status: "PENDING",
      assigned_at: r.assigned_at,
    }));

  const identity: TeamIdentity = {
    team_id: team.team_id,
    team_name: team.team_name,
    route: team.route,
    current_stage: team.current_stage,
    finished_at: team.finished_at,
    participants: [
      {
        name: team.participant_1_name,
        roll: team.participant_1_roll || null,
      },
      {
        name: team.participant_2_name,
        roll: team.participant_2_roll || null,
      },
      {
        name: team.participant_3_name,
        roll: team.participant_3_roll || null,
      },
    ],
  };

  // 2. Has the team already completed the entire event?
  if (team.finished_at) {
    return {
      authorized: false,
      status: "NOT_AUTHORIZED",
      reason: "EVENT_FINISHED",
      operator_message: "Team has already completed the event.",
      participant_message: "Wrong Location",
      team: identity,
      pending_remedials,
      station,
    };
  }

  // 3. Is this a PENDING remedial visit for this station?
  // (RULE-003, RULE-004: remedial assignment authorizes team even if station is outside current stage)
  const pendingRemedialForStation = pending_remedials.find(
    (r) => r.remedial_location === station
  );

  if (pendingRemedialForStation) {
    return {
      authorized: true,
      status: "AUTHORIZED_AS_REMEDIAL",
      reason: "REMEDIAL_VISIT",
      operator_message: `Authorized for remedial task (failed at ${pendingRemedialForStation.failed_location}).`,
      participant_message: "Authorized",
      team: identity,
      pending_remedials,
      station,
    };
  }

  // 4. Already NORMAL complete at this location?
  if (locations[station] === "NORMAL_COMPLETE") {
    return {
      authorized: false,
      status: "NOT_AUTHORIZED",
      reason: "ALREADY_COMPLETED",
      operator_message: `Team has already completed station ${station}.`,
      participant_message: "Wrong Location",
      team: identity,
      pending_remedials,
      station,
    };
  }

  // 5. Is this station in team's current stage?
  const stageLocs = ROUTE_STAGE_LOCATIONS[team.route]?.[team.current_stage];
  const isStationInCurrentStage = stageLocs?.includes(station) ?? false;

  if (!isStationInCurrentStage) {
    return {
      authorized: false,
      status: "NOT_AUTHORIZED",
      reason: "WRONG_STAGE",
      operator_message: `Station ${station} is not in Team's current stage (Stage ${team.current_stage}).`,
      participant_message: "Wrong Location",
      team: identity,
      pending_remedials,
      station,
    };
  }

  // 6. Is previous stage complete? (stage > 1: both locations of stage N-1 must have NORMAL completions)
  if (team.current_stage > 1) {
    const prevStageLocs =
      ROUTE_STAGE_LOCATIONS[team.route]?.[team.current_stage - 1];
    const isPrevStageComplete = prevStageLocs
      ? locations[prevStageLocs[0]] === "NORMAL_COMPLETE" &&
        locations[prevStageLocs[1]] === "NORMAL_COMPLETE"
      : true;

    if (!isPrevStageComplete) {
      return {
        authorized: false,
        status: "NOT_AUTHORIZED",
        reason: "PREVIOUS_STAGE_INCOMPLETE",
        operator_message: `Previous stage (Stage ${
          team.current_stage - 1
        }) has incomplete stations.`,
        participant_message: "Wrong Location",
        team: identity,
        pending_remedials,
        station,
      };
    }
  }

  // 7. Otherwise → AUTHORIZED (normal stage play)
  return {
    authorized: true,
    status: "AUTHORIZED",
    operator_message: `Authorized to play at station ${station}.`,
    participant_message: "Authorized",
    team: identity,
    pending_remedials,
    station,
  };
}

/**
 * Server-side helper to query database and evaluate eligibility.
 */
export async function fetchAndCheckEligibility(
  supabase: any,
  teamId: string,
  station: LocationCode
): Promise<{ result: EligibilityResult; error?: string }> {
  // Query team
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError) {
    return {
      result: checkEligibility({ team: null, station }),
      error: teamError.message,
    };
  }

  if (!team) {
    return {
      result: checkEligibility({ team: null, station }),
    };
  }

  // Query completions and pending remedials in parallel
  const remedialQuery = supabase
    .from("remedial_assignments")
    .select("id, failed_location, remedial_location, status, assigned_at")
    .eq("team_id", teamId);

  const [completionsRes, remedialsRes] = await Promise.all([
    supabase
      .from("location_completions")
      .select("location_code, completion_type, completed_at")
      .eq("team_id", teamId),
    typeof (remedialQuery as any).in === "function"
      ? (remedialQuery as any).in("status", ["PENDING", "FAILED_BACK_TO_QUEUE"])
      : (remedialQuery as any).eq("status", "PENDING"),
  ]);

  if (completionsRes.error) {
    return {
      result: checkEligibility({ team, station }),
      error: completionsRes.error.message,
    };
  }

  if (remedialsRes.error) {
    return {
      result: checkEligibility({ team, station }),
      error: remedialsRes.error.message,
    };
  }

  const result = checkEligibility({
    team,
    station,
    completions: completionsRes.data || [],
    remedialAssignments: remedialsRes.data || [],
  });

  return { result };
}
