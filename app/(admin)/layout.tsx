import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/getProfile";
import { AppShell } from "@/components/navigation/AppShell";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export const dynamic = "force-dynamic";

/**
 * Route guard layout for the Super Admin section (/admin/**).
 * Requires authentication and role = 'super_admin'.
 * Non-admins are redirected to /unauthorized.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.role !== "super_admin") {
    redirect("/unauthorized");
  }

  return (
    <AppShell
      userRole={profile.role}
      userEmail={profile.email}
      assignedStation={profile.assigned_station as LocationCode}
    >
      {children}
    </AppShell>
  );
}

