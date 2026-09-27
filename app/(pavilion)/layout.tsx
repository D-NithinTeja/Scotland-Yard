import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/getProfile";
import { AppShell } from "@/components/navigation/AppShell";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export const dynamic = "force-dynamic";

/**
 * Route guard layout for the Pavilion Operator section (/pavilion/**).
 * Accessible to Pavilion Operators and Super Admins.
 * Other roles (e.g. Location Operator) are redirected to /unauthorized.
 */
export default async function PavilionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  if (profile.role !== "pavilion_operator" && profile.role !== "super_admin") {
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

