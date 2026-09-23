import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordFinalCompletion } from "@/lib/pavilion/recordFinalCompletion";

/**
 * POST /api/pavilion/final-completion
 * Verifies that Stage 3 has been released and records the official event finish timestamp
 * with an immutable server timestamp — idempotent against duplicate calls.
 *
 * Requirements satisfied:
 *   - FR-034: Stage 3 verified completion unlocks final finish recording
 *   - FR-036 / FR-053: Monotonic forward-only state progression & DB integrity
 *   - FR-058 / RULE-010: Official server-generated timestamps
 *   - RULE-009: Team must complete Stage 3 before final finish
 *   - RULE-020: Server timestamp is immutable
 *   - RULE-021: Atomic and idempotent recording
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

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  // 4. Execute recordFinalCompletion
  const response = await recordFinalCompletion(supabase, {
    teamId,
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
