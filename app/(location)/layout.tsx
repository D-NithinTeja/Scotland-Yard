import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/getProfile";
import { AppShell } from "@/components/navigation/AppShell";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export const dynamic = "force-dynamic";

/**
 * Route guard layout for the Location Operator section (/location/**).
 * Accessible to Location Operators and Super Admins.
 * Other roles (e.g. Pavilion Operator) are redirected to /unauthorized.
 */
export default async function LocationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.role !== "location_operator" && profile.role !== "super_admin") {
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

