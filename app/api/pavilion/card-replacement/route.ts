import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toIST } from "@/lib/utils/time";

/**
 * POST /api/pavilion/card-replacement
 * Records a replacement route card issued by a Pavilion Operator when a physical card
 * is lost or damaged, and creates an immutable entry in the audit log.
 *
 * Requirements satisfied:
 *   - FR-033: Pavilion Operator issues replacement cards, recording reason
 *   - FR-049: Audit log records replacement card issuance
 *   - RULE-018: Reason is required; replacement_number is 1-based sequential per team
 *
 * Concurrency Risk / Edge Case:
 *   If two operators issue replacement cards for the same team concurrently,
 *   the replacement_number calculation (COUNT(*)+1) may compute the same number
 *   for both requests. In this case, the database unique constraint
 *   `uq_card_replacements_team_number (team_id, replacement_number)` will reject
 *   the duplicate insert with error code 23505 (CONFLICT). This is expected and
 *   acceptable since physical card issuance is an informational operational action
 *   performed by staff at the Pavilion desk.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  // 1. Authenticate caller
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
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "pavilion_operator" && profile?.role !== "super_admin") {
    return NextResponse.json(
      {
        error: "Forbidden: Pavilion Operator or Super Admin access required",
        code: "FORBIDDEN",
      },
      { status: 403 }
    );
  }

  // 3. Parse and validate payload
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
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!teamId) {
    return NextResponse.json(
      { error: "team_id is required", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (!reason) {
    return NextResponse.json(
      {
        error: "Reason is required and cannot be empty",
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  // 4. Verify team exists
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("team_id")
    .eq("team_id", teamId)
    .maybeSingle();

  if (teamError) {
    return NextResponse.json(
      { error: teamError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  if (!team) {
    return NextResponse.json(
      { error: `Team '${teamId}' not found`, code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  // 5. Compute replacement_number: COUNT(*) + 1 for this team
  const { count, error: countError } = await supabase
    .from("card_replacements")
    .select("*", { count: "exact", head: true })
    .eq("team_id", teamId);

  if (countError) {
    return NextResponse.json(
      { error: countError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  const replacementNumber = (count ?? 0) + 1;

  // 6. Insert replacement card record
  const { data: replacement, error: insertError } = await supabase
    .from("card_replacements")
    .insert({
      team_id: teamId,
      reason,
      replacement_number: replacementNumber,
      issued_by: user.id,
    })
    .select("id, replacement_number, issued_at")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json(
        {
          error:
            "A replacement card with this sequence number was already issued. Please retry.",
          code: "CONFLICT",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: insertError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  // 7. Insert audit log record
  const { error: auditError } = await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "CARD_REPLACEMENT",
    team_id: teamId,
    new_state: {
      replacement_id: replacement.id,
      replacement_number: replacement.replacement_number,
      reason,
    },
    metadata: {
      replacement_id: replacement.id,
      replacement_number: replacement.replacement_number,
      reason,
    },
  });

  if (auditError) {
    return NextResponse.json(
      { error: auditError.message, code: "DB_ERROR" },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      replacement_id: replacement.id,
      replacement_number: replacement.replacement_number,
      issued_at_ist: toIST(replacement.issued_at),
    },
    { status: 201 }
  );
}
