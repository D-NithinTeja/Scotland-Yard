import { toIST } from "@/lib/utils/time";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export type AttemptResult = "PASS" | "FAIL";

export interface ComputeAttemptNumberResult {
  attemptNumber: number;
  attemptsRemaining: number;
  canAttempt: boolean;
}

/**
 * Pure helper to compute attempt number and remaining attempts based on prior attempt count.
 */
export function computeAttemptNumber(
  priorAttemptsCount: number
): ComputeAttemptNumberResult {
  const attemptNumber = priorAttemptsCount + 1;
  const canAttempt = attemptNumber <= 3;
  const attemptsRemaining = Math.max(0, 3 - attemptNumber);

  return {
    attemptNumber,
    attemptsRemaining,
    canAttempt,
  };
}

export interface RecordAttemptParams {
  teamId: string;
  station: LocationCode;
  result: AttemptResult;
  operatorId: string;
  singleActionFail?: boolean;
}

export interface AttemptRecordResult {
  attempt_id: string;
  attempt_number: number;
  result: AttemptResult;
  created_at_ist: string;
  attempts_remaining: number;
}

export interface RecordAttemptResponse {
  data: AttemptRecordResult | null;
  error?: string;
  code?: string;
  status: number;
}

/**
 * Executes game attempt recording:
 * 1. Checks team existence
 * 2. Scopes attempt counting to current visit (normal vs remedial)
 * 3. Enforces 3-attempt limit
 * 4. Inserts game_attempts row
 * 5. Appends immutable audit_log record
 */
export async function recordGameAttempt(
  supabase: any,
  { teamId, station, result, operatorId, singleActionFail = false }: RecordAttemptParams
): Promise<RecordAttemptResponse> {
  // 1. Verify team existence
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("team_id")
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
      code: "NOT_FOUND",
      status: 404,
    };
  }

  // 2. Check context: is this an active remedial visit?
  const remedialBaseQuery = supabase
    .from("remedial_assignments")
    .select("id, assigned_at, completed_at")
    .eq("team_id", teamId)
    .eq("remedial_location", station);

  const { data: remedialAssignment, error: remedialError } =
    typeof remedialBaseQuery.in === "function"
      ? await remedialBaseQuery.in("status", ["PENDING", "FAILED_BACK_TO_QUEUE"]).maybeSingle()
      : await remedialBaseQuery.eq("status", "PENDING").maybeSingle();

  if (remedialError) {
    return {
      data: null,
      error: remedialError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  const isRemedial = !!remedialAssignment;

  // 3. Count existing attempts for this visit
  let attemptsQuery = supabase
    .from("game_attempts")
    .select("id", { count: "exact", head: true })
    .eq("team_id", teamId)
    .eq("location_code", station);

  if (isRemedial && (remedialAssignment?.completed_at || remedialAssignment?.assigned_at)) {
    attemptsQuery = attemptsQuery.gte(
      "created_at",
      remedialAssignment.completed_at || remedialAssignment.assigned_at
    );
  }

  const { count: priorAttemptsCount, error: countError } = await attemptsQuery;

  if (countError) {
    return {
      data: null,
      error: countError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  let effectivePriorCount = priorAttemptsCount ?? 0;

  // If prior attempts >= 3, check if the last attempt was from a previous visit (> 15s ago, e.g. re-queue)
  if (effectivePriorCount >= 3) {
    try {
      const { data: latestAttempt } = await supabase
        .from("game_attempts")
        .select("created_at")
        .eq("team_id", teamId)
        .eq("location_code", station)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestAttempt?.created_at) {
        const timeSinceLastMs = Date.now() - new Date(latestAttempt.created_at).getTime();
        // If last attempt was more than 15 seconds ago, the team has re-queued for a fresh visit
        if (timeSinceLastMs > 15000) {
          effectivePriorCount = 0;
        }
      }
    } catch {
      // Keep effectivePriorCount if query fails
    }
  }

  // 4. Compute attempt number and enforce 3-attempt limit
  const { attemptNumber, attemptsRemaining, canAttempt } = computeAttemptNumber(
    effectivePriorCount
  );

  if (!canAttempt) {
    return {
      data: null,
      error: "Maximum attempts reached (3 attempts limit exceeded)",
      code: "MAX_ATTEMPTS_EXCEEDED",
      status: 400,
    };
  }

  // 5. If single-action fail: record all remaining attempts up to attempt 3 in a single batch insert
  if (result === "FAIL" && singleActionFail) {
    const rowsToInsert = [];
    for (let attNum = attemptNumber; attNum <= 3; attNum++) {
      rowsToInsert.push({
        team_id: teamId,
        location_code: station,
        attempt_number: attNum,
        result: "FAIL",
        operator_id: operatorId,
      });
    }

    const { data: insertedRows, error: insertError } = await supabase
      .from("game_attempts")
      .insert(rowsToInsert)
      .select("id, created_at");

    if (insertError) {
      return {
        data: null,
        error: insertError.message,
        code: "DB_ERROR",
        status: 500,
      };
    }

    const lastAttemptRow = Array.isArray(insertedRows)
      ? insertedRows[insertedRows.length - 1]
      : insertedRows;

    // Append audit log for single-action fail completion
    if (lastAttemptRow) {
      await supabase.from("audit_log").insert({
        actor_id: operatorId,
        action: "GAME_ATTEMPT",
        team_id: teamId,
        location_code: station,
        new_state: {
          attempt_id: lastAttemptRow.id,
          attempt_number: 3,
          result: "FAIL",
          single_action_fail: true,
          is_remedial: isRemedial,
        },
        metadata: {
          attempt_id: lastAttemptRow.id,
          attempt_number: 3,
          result: "FAIL",
          single_action_fail: true,
          is_remedial: isRemedial,
          remedial_assignment_id: remedialAssignment?.id || null,
        },
      });

      return {
        data: {
          attempt_id: lastAttemptRow.id,
          attempt_number: 3,
          result: "FAIL",
          created_at_ist: toIST(lastAttemptRow.created_at),
          attempts_remaining: 0,
        },
        status: 201,
      };
    }
  }

  // 5b. Standard single attempt record
  const { data: attemptRow, error: insertError } = await supabase
    .from("game_attempts")
    .insert({
      team_id: teamId,
      location_code: station,
      attempt_number: attemptNumber,
      result,
      operator_id: operatorId,
    })
    .select("id, created_at")
    .single();

  if (insertError) {
    return {
      data: null,
      error: insertError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  // 6. Insert audit log record
  const { error: auditError } = await supabase.from("audit_log").insert({
    actor_id: operatorId,
    action: "GAME_ATTEMPT",
    team_id: teamId,
    location_code: station,
    new_state: {
      attempt_id: attemptRow.id,
      attempt_number: attemptNumber,
      result,
      is_remedial: isRemedial,
    },
    metadata: {
      attempt_id: attemptRow.id,
      attempt_number: attemptNumber,
      result,
      is_remedial: isRemedial,
      remedial_assignment_id: remedialAssignment?.id || null,
    },
  });

  if (auditError) {
    return {
      data: null,
      error: auditError.message,
      code: "DB_ERROR",
      status: 500,
    };
  }

  return {
    data: {
      attempt_id: attemptRow.id,
      attempt_number: attemptNumber,
      result,
      created_at_ist: toIST(attemptRow.created_at),
      attempts_remaining: attemptsRemaining,
    },
    status: 201,
  };
}
