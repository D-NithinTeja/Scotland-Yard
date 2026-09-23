import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { detectAnomalies } from "@/lib/anomalies/detectAnomalies";

/**
 * POST /api/admin/anomalies/detect
 * Runs operational anomaly detection rules against all event tables.
 * Automatically de-duplicates and inserts newly flagged issues into anomaly_flags.
 *
 * Requirements satisfied:
 *   - FR-043: 7 anomaly types detected and surfaced
 *   - FR-044: Informational flag generation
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

export async function POST(_request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let client = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      client = createAdminClient();
    }
  } catch {
    client = supabase;
  }

  try {
    const result = await detectAnomalies(client);
    return NextResponse.json(
      {
        success: true,
        detected_count: result.detected_count,
        new_flags_count: result.new_flags_count,
        new_flags: result.new_flags,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to execute anomaly detection" },
      { status: 500 }
    );
  }
}
