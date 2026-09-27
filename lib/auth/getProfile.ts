import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type UserRole =
  | "super_admin"
  | "pavilion_operator"
  | "location_operator";

export interface UserProfile {
  id: string;
  email?: string;
  role: UserRole;
  assigned_station: string | null;
}

/**
 * Server-side helper that retrieves the profile for the current authenticated session.
 * Memoized per-request using React cache() to avoid duplicate auth/profile lookups.
 *
 * Requirements satisfied:
 *   - FR-001: All users must authenticate before accessing any feature
 *   - FR-002: Three roles: Super Admin, Pavilion Operator, Location Operator
 *   - FR-005: Each Location Operator assigned to exactly one station
 *   - FR-009: Authorization enforced at DB/server layer
 */
export const getProfile = cache(async function getProfile(): Promise<UserProfile | null> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("id, role, assigned_station")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return null;
  }

  return {
    id: profile.id,
    email: user.email,
    role: profile.role as UserRole,
    assigned_station: profile.assigned_station,
  };
});
