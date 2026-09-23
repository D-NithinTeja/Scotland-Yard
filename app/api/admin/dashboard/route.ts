import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDashboardStats } from "@/lib/admin/getDashboardStats";

/**
 * GET /api/admin/dashboard
 * Returns all aggregated event stats for the admin dashboard in a single efficient response.
 *
 * Requirements satisfied:
 *   - FR-041: Aggregated event stats (teams, routes, stages, remedials, finishes, anomalies, feed)
 *   - FR-002: Super admin access control
 *   - NFR-002: Efficient parallel aggregation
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

export async function GET(_request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // Use service role admin client if available to ensure all tables are accessible
  let queryClient = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      queryClient = createAdminClient();
    }
  } catch {
    queryClient = supabase;
  }

  try {
    const stats = await getDashboardStats(queryClient);
    return NextResponse.json(stats, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to generate dashboard statistics" },
      { status: 500 }
    );
  }
}
