import { toIST } from "@/lib/utils/time";
import { ROUTE_STAGE_LOCATIONS } from "@/lib/teams/getTeamStatus";

export interface RecordFinalCompletionParams {
  teamId: string;
  operatorId: string;
}

export interface FinalCompletionResult {
  team_id: string;
  finished_at_utc: string;
  finished_at_ist: string;
  is_new: boolean;
}

export interface RecordFinalCompletionResponse {
  data: FinalCompletionResult | null;
  error?: string;
  code?: string;
  status: number;
}

/**
 * Records the official event finish timestamp for a team.
 *
 * Requirements satisfied:
 *   - FR-034: Stage 3 verified completion unlocks final finish recording
 *   - FR-036 / FR-053: Monotonic forward-only state progression
 *   - FR-058 / RULE-010: Official server-generated timestamps
 *   - RULE-009: Team must complete Stage 3 before final finish
 *   - RULE-020: Server timestamp is immutable
 *   - RULE-021: Atomic and idempotent recording
 */
export async function recordFinalCompletion(
  supabase: any,
  { teamId, operatorId }: RecordFinalCompletionParams
): Promise<RecordFinalCompletionResponse> {
  // 1. Try atomic PostgreSQL RPC first
  if (typeof supabase?.rpc === "function") {
    try {
      const { data, error } = await supabase.rpc("record_final_completion", {
        p_team_id: teamId,
        p_operator_id: operatorId,
      });

      if (!error && data) {
        return {
          data: {
            team_id: data.team_id,
            finished_at_utc: data.finished_at_utc,
            finished_at_ist: toIST(data.finished_at_utc),
            is_new: Boolean(data.is_new),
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
        if (error.code === "P0008") {
          // If RPC returned P0008, verify whether Stage 3 is actually complete.
          // In deployed environments where the older RPC requires stage_transitions(stage_number=3)
          // to already exist, check location_completions directly. If Stage 3 locations are complete,
          // insert the stage_transitions row and retry the RPC.
          if (typeof supabase?.from === "function") {
            try {
              const { data: teamCheck } = await supabase
                .from("teams")
                .select("team_id, route, current_stage")
                .eq("team_id", teamId)
                .maybeSingle();

              if (teamCheck && (teamCheck.current_stage ?? 1) >= 3) {
                const stage3Locs =
                  ROUTE_STAGE_LOCATIONS[
                    teamCheck.route as "WHITE" | "MILK" | "DARK"
                  ]?.[3];

                if (stage3Locs && stage3Locs.length === 2) {
                  const { data: completions } = await supabase
                    .from("location_completions")
                    .select("location_code")
                    .eq("team_id", teamId)
                    .eq("completion_type", "NORMAL")
                    .in("location_code", stage3Locs);

                  if (completions && completions.length >= 2) {
                    // Stage 3 is fully complete! Insert stage_transitions row
                    await supabase.from("stage_transitions").insert({
                      team_id: teamId,
                      stage_number: 3,
                      operator_id: operatorId,
                      transitioned_at: new Date().toISOString(),
                    });

                    // Retry RPC now that stage_transitions exists
                    const retry = await supabase.rpc("record_final_completion", {
                      p_team_id: teamId,
                      p_operator_id: operatorId,
                    });

                    if (!retry.error && retry.data) {
                      return {
                        data: {
                          team_id: retry.data.team_id,
                          finished_at_utc: retry.data.finished_at_utc,
                          finished_at_ist: toIST(retry.data.finished_at_utc),
                          is_new: Boolean(retry.data.is_new),
                        },
                        status: 200,
                      };
                    }
                  }
                }
              }
            } catch {
              // Ignore and fall through to standard error response
            }
          }

          return {
            data: null,
            error: "Stage 3 is not complete. Team must complete Stage 3 before final finish can be recorded.",
            code: "STAGE_3_INCOMPLETE",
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

  // Idempotency: If finished_at already set, return existing without duplicating audit log
  if (team.finished_at) {
    return {
      data: {
        team_id: teamId,
        finished_at_utc: team.finished_at,
        finished_at_ist: toIST(team.finished_at),
        is_new: false,
      },
      status: 200,
    };
  }

  // Verify stage_transitions row exists for stage_number=3 for this team OR Stage 3 locations are complete
  const { data: stage3Transition, error: stage3Error } = await supabase
    .from("stage_transitions")
    .select("id")
    .eq("team_id", teamId)
    .eq("stage_number", 3)
    .maybeSingle();

  if (stage3Error) {
    return {
      data: null,
      error: stage3Error.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  let isStage3Complete = Boolean(stage3Transition);

  if (!isStage3Complete && (team.current_stage ?? 1) >= 3) {
    const stage3Locs =
      ROUTE_STAGE_LOCATIONS[team.route as "WHITE" | "MILK" | "DARK"]?.[3];

    if (stage3Locs && stage3Locs.length === 2) {
      const { data: completions, error: compError } = await supabase
        .from("location_completions")
        .select("location_code")
        .eq("team_id", teamId)
        .eq("completion_type", "NORMAL")
        .in("location_code", stage3Locs);

      if (!compError && completions && completions.length >= 2) {
        isStage3Complete = true;
      }
    }
  }

  if (!isStage3Complete) {
    return {
      data: null,
      error: "Stage 3 is not complete. Team must complete Stage 3 before final finish can be recorded.",
      code: "STAGE_3_INCOMPLETE",
      status: 400,
    };
  }

  const serverTime = new Date().toISOString();

  // Ensure stage_transitions row exists for stage 3
  if (!stage3Transition) {
    try {
      await supabase.from("stage_transitions").insert({
        team_id: teamId,
        stage_number: 3,
        operator_id: operatorId,
        transitioned_at: serverTime,
      });
    } catch {
      // Ignore if conflict
    }
  }

  // Update teams.finished_at
  const { data: updatedTeam, error: updateError } = await supabase
    .from("teams")
    .update({
      finished_at: serverTime,
      updated_at: serverTime,
    })
    .eq("team_id", teamId)
    .is("finished_at", null)
    .select("finished_at")
    .single();

  if (updateError) {
    // If another operator raced and updated finished_at first
    const { data: racedTeam } = await supabase
      .from("teams")
      .select("finished_at")
      .eq("team_id", teamId)
      .maybeSingle();

    if (racedTeam?.finished_at) {
      return {
        data: {
          team_id: teamId,
          finished_at_utc: racedTeam.finished_at,
          finished_at_ist: toIST(racedTeam.finished_at),
          is_new: false,
        },
        status: 200,
      };
    }

    return {
      data: null,
      error: updateError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  const finishedAtUtc = updatedTeam.finished_at || serverTime;

  // Insert audit_log: action='FINAL_COMPLETION'
  await supabase.from("audit_log").insert({
    actor_id: operatorId,
    action: "FINAL_COMPLETION",
    team_id: teamId,
    location_code: null,
    new_state: {
      finished_at: finishedAtUtc,
    },
    metadata: {
      route: team.route,
      final_stage: 3,
    },
    created_at: finishedAtUtc,
  });

  return {
    data: {
      team_id: teamId,
      finished_at_utc: finishedAtUtc,
      finished_at_ist: toIST(finishedAtUtc),
      is_new: true,
    },
    status: 200,
  };
}
