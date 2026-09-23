import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/getProfile";
import { RemedialConfirmCard } from "@/components/location/RemedialConfirmCard";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { getTeamDisplayName } from "@/lib/teams/teamName";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowLeft, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ team_id: string }>;
}): Promise<Metadata> {
  const { team_id } = await params;
  const decodedId = decodeURIComponent(team_id).trim().toUpperCase();
  return {
    title: `Remedial Assignment — Team ${decodedId} — Location Operations`,
    description: `Remedial task assignment for Team ${decodedId}`,
  };
}

export default async function RemedialAssignPage({
  params,
}: {
  params: Promise<{ team_id: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  const stationCode = (profile.assigned_station as LocationCode) || null;

  if (!stationCode) {
    return (
      <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
        <div className="max-w-xl mx-auto bg-card rounded-2xl shadow-xs border border-border p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-foreground">No Station Assigned</h1>
          <p className="text-sm text-muted-foreground">
            You must have an assigned station to assign remedial tasks.
          </p>
          <Link
            href="/location"
            className={cn(buttonVariants({ variant: "default", size: "sm" }), "text-xs")}
          >
            Back to Home
          </Link>
        </div>
      </main>
    );
  }

  const stationName = LOCATION_NAMES[stationCode] || "Official Station";

  let teamName: string | null = null;
  try {
    const supabase = await createClient();
    const { data: team } = await supabase
      .from("teams")
      .select("team_id, team_name, participant_1_name")
      .eq("team_id", decodedTeamId)
      .maybeSingle();

    teamName = team ? getTeamDisplayName(team) : null;
  } catch {
    // Graceful fallback when executed in test environments without cookies() request store
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Top bar with Station branding */}
        <header className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-2">
            <Link
              href="/location"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              <span>Station Home</span>
            </Link>
            <span className="text-muted-foreground text-xs">/</span>
            <span className="text-xs font-semibold text-foreground">
              {stationCode} — {stationName}
            </span>
          </div>

          <form action={logout}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground hover:text-foreground h-8"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Sign out
            </Button>
          </form>
        </header>

        {/* Remedial Assignment Card */}
        <RemedialConfirmCard
          teamId={decodedTeamId}
          teamName={teamName}
          stationCode={stationCode}
          stationName={stationName}
        />
      </div>
    </main>
  );
}
