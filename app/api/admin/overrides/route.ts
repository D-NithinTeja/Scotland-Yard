import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { applyOverride } from "@/lib/admin/applyOverride";

/**
 * POST /api/admin/overrides
 * Applies a manual state correction with a mandatory justification reason.
 * Captures previous state and writes an immutable audit record without altering historical entries.
 *
 * Requirements satisfied:
 *   - FR-045: Super Admin state overrides
 *   - FR-046: Mandatory written reason (>= 10 chars)
 *   - FR-047: Never modifies or deletes historical records
 *   - FR-048: Captures actor, action, team, old_state, new_state, reason, timestamp
 *   - RULE-011: Strict audit trail on manual overrides
 */

async function authorizeSuperAdmin(supabase: any) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error || !profile || profile.role !== "super_admin") {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: Super Admin access required",
    };
  }

  return { authorized: true, user };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  const { team_id, override_type, payload, reason } = body;

  if (!reason || typeof reason !== "string" || reason.trim().length < 10) {
    return NextResponse.json(
      {
        error: "A justification reason of at least 10 characters is mandatory",
        code: "INVALID_REASON",
      },
      { status: 400 }
    );
  }

  // Use service role admin client if available to ensure RLS bypass for administrative corrections
  let client = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      client = createAdminClient();
    }
  } catch {
    client = supabase;
  }

  try {
    const result = await applyOverride(client, {
      team_id,
      override_type,
      payload,
      reason,
      actor_id: auth.user.id,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to apply override" },
      { status: 400 }
    );
  }
}
