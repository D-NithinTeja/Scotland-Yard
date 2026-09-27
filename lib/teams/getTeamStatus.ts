import { cache } from "react";

/**
 * Team status computation and lookup helpers — Scotland Yard Operations Application
 *
 * Requirements satisfied:
 *   - FR-016: Location Operator enters Team ID to retrieve identity and current status
 *   - FR-017: Display participant names and roll numbers for identity verification
 *   - FR-025: Pending remedial visible on team record everywhere team is searched
 *   - FR-028: Pavilion Operator enters Team ID to retrieve complete digital progress
 *   - FR-029: Pavilion displays all location statuses, remedial status, and stage progression state
 */

export type LocationCode = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export const ALL_LOCATIONS: LocationCode[] = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
];

export type LocationCompletionStatus =
  | "NORMAL_COMPLETE"
  | "REMEDIAL_COMPLETE"
  | "NOT_COMPLETE";

export interface TeamParticipant {
  name: string;
  roll: string | null;
}

export interface TeamIdentity {
  team_id: string;
  team_name?: string | null;
  route: "WHITE" | "MILK" | "DARK";
  current_stage: number;
  finished_at: string | null;
  participants: TeamParticipant[];
}

export interface PendingRemedial {
  id?: string;
  failed_location: string;
  remedial_location: string;
  status: "PENDING";
  assigned_at?: string;
}

export interface StageTransitionRecord {
  stage_number: number;
  transitioned_at: string;
  operator_id?: string;
}

export interface StageState {
  current_stage: number;
  is_stage_complete: boolean;
  is_finished: boolean;
  transitions: StageTransitionRecord[];
}

export interface LocationDetail {
  status: LocationCompletionStatus;
  has_normal: boolean;
  has_remedial: boolean;
  completed_at?: string | null;
}

export interface TeamStatusResult {
  team: TeamIdentity;
  locations: Record<LocationCode, LocationCompletionStatus>;
  location_details: Record<LocationCode, LocationDetail>;
  pending_remedials: PendingRemedial[];
  stage_state: StageState;
}

export const ROUTE_STAGE_LOCATIONS: Record<
  string,
  Record<number, [LocationCode, LocationCode]>
> = {
  WHITE: {
    1: ["A1", "A2"],
    2: ["B1", "B2"],
    3: ["C1", "C2"],
  },
  MILK: {
    1: ["B1", "B2"],
    2: ["C1", "C2"],
    3: ["A1", "A2"],
  },
  DARK: {
    1: ["C1", "C2"],
    2: ["A1", "A2"],
    3: ["B1", "B2"],
  },
};

export interface RawCompletionRecord {
  location_code: string;
  completion_type: "NORMAL" | "REMEDIAL";
  completed_at?: string;
}

export interface RawRemedialRecord {
  id?: string;
  failed_location: string;
  remedial_location: string;
  status: string;
  assigned_at?: string;
}

export interface RawTeamRecord {
  team_id: string;
  team_name?: string | null;
  route: "WHITE" | "MILK" | "DARK";
  current_stage: number;
  finished_at: string | null;
  participant_1_name: string;
  participant_1_roll?: string | null;
  participant_2_name: string;
  participant_2_roll?: string | null;
  participant_3_name: string;
  participant_3_roll?: string | null;
}

/**
 * Computes location completion statuses for all 6 locations from raw database completions.
 * Rule:
 *   - If NORMAL completion exists -> NORMAL_COMPLETE
 *   - If only REMEDIAL completion exists -> REMEDIAL_COMPLETE
 *   - Otherwise -> NOT_COMPLETE
 */
export function computeLocationStatuses(
  completions: RawCompletionRecord[]
): {
  locations: Record<LocationCode, LocationCompletionStatus>;
  location_details: Record<LocationCode, LocationDetail>;
} {
  const locations = {} as Record<LocationCode, LocationCompletionStatus>;
  const location_details = {} as Record<LocationCode, LocationDetail>;

  for (const code of ALL_LOCATIONS) {
    const locCompletions = completions.filter((c) => c.location_code === code);
    const normal = locCompletions.find((c) => c.completion_type === "NORMAL");
    const remedial = locCompletions.find((c) => c.completion_type === "REMEDIAL");

    let status: LocationCompletionStatus = "NOT_COMPLETE";
    let completedAt: string | null = null;

    if (normal) {
      status = "NORMAL_COMPLETE";
      completedAt = normal.completed_at || null;
    } else if (remedial) {
      status = "REMEDIAL_COMPLETE";
      completedAt = remedial.completed_at || null;
    }

    locations[code] = status;
    location_details[code] = {
      status,
      has_normal: !!normal,
      has_remedial: !!remedial,
      completed_at: completedAt,
    };
  }

  return { locations, location_details };
}

/**
 * Derives full team status result from team record, completions, remedials, and transitions.
 */
export function computeTeamStatus(
  team: RawTeamRecord,
  completions: RawCompletionRecord[],
  remedials: RawRemedialRecord[],
  transitions: StageTransitionRecord[] = []
): TeamStatusResult {
  const { locations, location_details } = computeLocationStatuses(completions);

  // Filter pending/active remedials (includes PENDING and FAILED_BACK_TO_QUEUE)
  const pending_remedials: PendingRemedial[] = remedials
    .filter((r) => r.status === "PENDING" || r.status === "FAILED_BACK_TO_QUEUE")
    .map((r) => ({
      id: r.id,
      failed_location: r.failed_location,
      remedial_location: r.remedial_location,
      status: "PENDING",
      assigned_at: r.assigned_at,
    }));

  // Determine stage completion: both locations for current_stage must be NORMAL_COMPLETE
  const stageLocs = ROUTE_STAGE_LOCATIONS[team.route]?.[team.current_stage];
  const is_stage_complete = stageLocs
    ? locations[stageLocs[0]] === "NORMAL_COMPLETE" &&
      locations[stageLocs[1]] === "NORMAL_COMPLETE"
    : false;

  const stage_state: StageState = {
    current_stage: team.current_stage,
    is_stage_complete,
    is_finished: !!team.finished_at,
    transitions,
  };

  const identity: TeamIdentity = {
    team_id: team.team_id,
    team_name: team.team_name || null,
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

  return {
    team: identity,
    locations,
    location_details,
    pending_remedials,
    stage_state,
  };
}

/**
 * Server-side helper to fetch team status using Supabase client.
 * Memoized per-request using React cache() to deduplicate metadata & page rendering calls.
 */
export const fetchTeamStatus = cache(async function fetchTeamStatus(
  supabase: any,
  teamId: string
): Promise<{ data: TeamStatusResult | null; error?: string; notFound?: boolean }> {
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError) {
    return { data: null, error: teamError.message };
  }

  if (!team) {
    return { data: null, notFound: true };
  }

  const remedialQuery = supabase
    .from("remedial_assignments")
    .select("id, failed_location, remedial_location, status, assigned_at")
    .eq("team_id", teamId);

  const [completionsRes, remedialsRes, transitionsRes] = await Promise.all([
    supabase
      .from("location_completions")
      .select("location_code, completion_type, completed_at")
      .eq("team_id", teamId),
    typeof (remedialQuery as any).in === "function"
      ? (remedialQuery as any).in("status", ["PENDING", "FAILED_BACK_TO_QUEUE"])
      : (remedialQuery as any).eq("status", "PENDING"),
    supabase
      .from("stage_transitions")
      .select("stage_number, transitioned_at, operator_id")
      .eq("team_id", teamId)
      .order("stage_number", { ascending: true }),
  ]);

  if (completionsRes.error) {
    return { data: null, error: completionsRes.error.message };
  }

  if (remedialsRes.error) {
    return { data: null, error: remedialsRes.error.message };
  }

  if (transitionsRes.error) {
    return { data: null, error: transitionsRes.error.message };
  }

  const result = computeTeamStatus(
    team,
    completionsRes.data || [],
    remedialsRes.data || [],
    transitionsRes.data || []
  );

  return { data: result };
});

