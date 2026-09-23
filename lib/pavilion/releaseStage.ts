import { toIST } from "@/lib/utils/time";
import {
  type LocationCode,
  ROUTE_STAGE_LOCATIONS,
} from "@/lib/teams/getTeamStatus";

export interface ReleaseStageParams {
  teamId: string;
  stageNumber: number;
  operatorId: string;
}

export interface StageReleaseResult {
  transition_id: string;
  stage_number: number;
  transitioned_at_utc: string;
  transitioned_at_ist: string;
  already_released: boolean;
}

export interface ReleaseStageResponse {
  data: StageReleaseResult | null;
  error?: string;
  code?: string;
  status: number;
}

/**
 * Normalizes route string to match ROUTE_STAGE_LOCATIONS key.
 */
function normalizeRoute(route: string): "WHITE" | "MILK" | "DARK" | null {
  const upper = route?.toUpperCase();
  if (upper === "WHITE" || upper === "W") return "WHITE";
  if (upper === "MILK" || upper === "M") return "MILK";
  if (upper === "DARK" || upper === "D") return "DARK";
  return null;
}

/**
 * Atomically releases a stage for a team:
 * Invokes the PostgreSQL stored function `release_stage`, with client-level fallback
 * for testing and environments where the RPC is not loaded.
 *
 * Requirements satisfied:
 *   - FR-030: Stage release blocked unless both stage locations have NORMAL completion records
 *   - FR-032: Atomic and idempotent stage release (unique constraint on team_id + stage_number)
 *   - FR-036 / FR-053: Database integrity and state transition validation
 *   - FR-039 / FR-057: Concurrency control prevents duplicate releases
 *   - FR-058 / RULE-010: Server-generated timestamps
 *   - NFR-009 / RULE-007 / RULE-008: Stage progression prerequisites
 */
export async function releaseStage(
  supabase: any,
  { teamId, stageNumber, operatorId }: ReleaseStageParams
): Promise<ReleaseStageResponse> {
  // Validate stage number
  if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 3) {
    return {
      data: null,
      error: `Invalid stage number: ${stageNumber}. Must be between 1 and 3`,
      code: "INVALID_STAGE",
      status: 400,
    };
  }

  // 1. Try atomic PostgreSQL RPC first
  if (typeof supabase?.rpc === "function") {
    try {
      const { data, error } = await supabase.rpc("release_stage", {
        p_team_id: teamId,
        p_stage_number: stageNumber,
        p_operator_id: operatorId,
      });

      if (!error && data) {
        return {
          data: {
            transition_id: data.transition_id,
            stage_number: data.stage_number,
            transitioned_at_utc: data.transitioned_at_utc,
            transitioned_at_ist: toIST(data.transitioned_at_utc),
            already_released: Boolean(data.already_released),
          },
          status: 200,
        };
      }

      if (error) {
        if (error.code === "P0002") {
          return {
            data: null,
            error: `Team '${teamId}' not found`,
            code: "TEAM_NOT_FOUND",
            status: 404,
          };
        }
        if (error.code === "P0003") {
          return {
            data: null,
            error: "Team has already finished the event",
            code: "EVENT_FINISHED",
            status: 400,
          };
        }
        if (error.code === "P0005") {
          return {
            data: null,
            error: `Route stage configuration not found for stage ${stageNumber}`,
            code: "ROUTE_STAGE_NOT_FOUND",
            status: 400,
          };
        }
        if (error.code === "P0006") {
          return {
            data: null,
            error: error.message || "Invalid stage number",
            code: "INVALID_STAGE",
            status: 400,
          };
        }
        if (error.code === "P0007") {
          return {
            data: null,
            error: "Stage locations incomplete. Both locations must have NORMAL completion records before stage can be released.",
            code: "STAGE_LOCATIONS_INCOMPLETE",
            status: 400,
          };
        }

        const isRpcMissing =
          error.message?.includes("function") ||
          error.code === "PGRST202" ||
          error.code === "42883";

        if (!isRpcMissing) {
          return {
            data: null,
            error: error.message,
            code: "DB_ERROR",
            status: 500,
          };
        }
      }
    } catch {
      // Fall through to client fallback
    }
  }

  // 2. Client-level fallback
  // Verify team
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

  // Check if already released (Idempotency)
  const { data: existingTransition, error: existingError } = await supabase
    .from("stage_transitions")
    .select("id, transitioned_at")
    .eq("team_id", teamId)
    .eq("stage_number", stageNumber)
    .maybeSingle();

  if (existingError) {
    return {
      data: null,
      error: existingError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  if (existingTransition) {
    return {
      data: {
        transition_id: existingTransition.id,
        stage_number: stageNumber,
        transitioned_at_utc: existingTransition.transitioned_at,
        transitioned_at_ist: toIST(existingTransition.transitioned_at),
        already_released: true,
      },
      status: 200,
    };
  }

  // Look up required stage locations
  const normRoute = normalizeRoute(team.route);
  if (!normRoute) {
    return {
      data: null,
      error: `Invalid route '${team.route}' for team '${teamId}'`,
      code: "INVALID_ROUTE",
      status: 400,
    };
  }

  const stageLocs = ROUTE_STAGE_LOCATIONS[normRoute]?.[stageNumber];
  if (!stageLocs || stageLocs.length !== 2) {
    return {
      data: null,
      error: `Route stage configuration not found for stage ${stageNumber}`,
      code: "ROUTE_STAGE_NOT_FOUND",
      status: 400,
    };
  }

  const [loc1, loc2] = stageLocs;

  // Verify BOTH locations have NORMAL completions
  const { data: completions, error: completionsError } = await supabase
    .from("location_completions")
    .select("location_code")
    .eq("team_id", teamId)
    .eq("completion_type", "NORMAL")
    .in("location_code", [loc1, loc2]);

  if (completionsError) {
    return {
      data: null,
      error: completionsError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  const completedCodes = new Set((completions || []).map((c: any) => c.location_code));
  if (!completedCodes.has(loc1) || !completedCodes.has(loc2)) {
    return {
      data: null,
      error: "Stage locations incomplete. Both locations must have NORMAL completion records before stage can be released.",
      code: "STAGE_LOCATIONS_INCOMPLETE",
      status: 400,
    };
  }

  // Insert stage_transitions
  const serverTime = new Date().toISOString();
  const { data: insertedTransition, error: insertError } = await supabase
    .from("stage_transitions")
    .insert({
      team_id: teamId,
      stage_number: stageNumber,
      operator_id: operatorId,
    })
    .select("id, transitioned_at")
    .single();

  if (insertError) {
    // If unique constraint conflict, fetch existing transition
    if (insertError.code === "23505" || insertError.message?.includes("unique")) {
      const { data: raceExisting } = await supabase
        .from("stage_transitions")
        .select("id, transitioned_at")
        .eq("team_id", teamId)
        .eq("stage_number", stageNumber)
        .maybeSingle();

      if (raceExisting) {
        return {
          data: {
            transition_id: raceExisting.id,
            stage_number: stageNumber,
            transitioned_at_utc: raceExisting.transitioned_at,
            transitioned_at_ist: toIST(raceExisting.transitioned_at),
            already_released: true,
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

  const transitionedAtUtc = insertedTransition.transitioned_at || serverTime;

  // Update teams.current_stage if stageNumber < 3
  if (stageNumber < 3) {
    await supabase
      .from("teams")
      .update({
        current_stage: Math.max(team.current_stage, stageNumber + 1),
        updated_at: transitionedAtUtc,
      })
      .eq("team_id", teamId);
  }

  // Insert audit_log: action='STAGE_RELEASED'
  await supabase.from("audit_log").insert({
    actor_id: operatorId,
    action: "STAGE_RELEASED",
    team_id: teamId,
    location_code: null,
    new_state: {
      transition_id: insertedTransition.id,
      stage_number: stageNumber,
      transitioned_at: transitionedAtUtc,
    },
    metadata: {
      stage_number: stageNumber,
      route: normRoute,
    },
    created_at: transitionedAtUtc,
  });

  return {
    data: {
      transition_id: insertedTransition.id,
      stage_number: stageNumber,
      transitioned_at_utc: transitionedAtUtc,
      transitioned_at_ist: toIST(transitionedAtUtc),
      already_released: false,
    },
    status: 200,
  };
}
