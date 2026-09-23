import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { releaseStage } from "@/lib/pavilion/releaseStage";

/**
 * POST /api/pavilion/stage-release
 * Atomically verifies that both stage locations have NORMAL completion records
 * and records the stage transition in stage_transitions — idempotent against duplicate/concurrent releases.
 *
 * Requirements satisfied:
 *   - FR-030: Stage release blocked unless both stage locations have NORMAL completion records
 *   - FR-032: Atomic and idempotent stage release (unique constraint on team_id + stage_number)
 *   - FR-036 / FR-053: Database integrity and state transition validation
 *   - FR-039 / FR-057: Concurrency control prevents duplicate releases
 *   - FR-058 / RULE-010: Server-generated timestamps
 *   - NFR-009 / RULE-007 / RULE-008: Stage progression prerequisites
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
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return NextResponse.json(
      { error: "User profile not found", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  if (profile.role !== "pavilion_operator" && profile.role !== "super_admin") {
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
  const rawStage = body?.stage_number;
  const stageNumber = Number(rawStage);

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 3) {
    return NextResponse.json(
      {
        error: "stage_number is required and must be an integer between 1 and 3",
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  // 4. Execute releaseStage
  const response = await releaseStage(supabase, {
    teamId,
    stageNumber,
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
