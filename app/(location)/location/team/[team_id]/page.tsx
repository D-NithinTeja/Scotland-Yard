import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/getProfile";
import { fetchAndCheckEligibility } from "@/lib/eligibility/checkEligibility";
import { TeamStatusCard } from "@/components/location/TeamStatusCard";
import { StationSwitcher } from "@/components/location/StationSwitcher";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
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
    title: `Team ${decodedId} Check-In — Location Operations`,
    description: `Station eligibility and participant check-in for Team ${decodedId}`,
  };
}

export default async function LocationTeamPage({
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
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="bg-card rounded-2xl shadow-xs border border-border p-8 text-center space-y-4">
            <h1 className="text-xl font-bold text-foreground">
              No Station Assigned
            </h1>
            <p className="text-sm text-muted-foreground">
              Select an active operating station to check team eligibility.
            </p>
            <div className="flex justify-center">
              <StationSwitcher currentStation={null} />
            </div>
            <div>
              <Link
                href="/location"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
              >
                Back to Station Portal
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const stationName = LOCATION_NAMES[stationCode] || stationCode;

  const supabase = await createClient();
  const { result } = await fetchAndCheckEligibility(
    supabase,
    decodedTeamId,
    stationCode
  );

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border">
          <Link
            href="/location"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs self-start")}
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            <span>Back to Station {stationCode}</span>
          </Link>

          <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
            {/* Active Station Display & Switcher */}
            <StationSwitcher
              currentStation={stationCode}
              currentStationName={stationName}
              compact={true}
            />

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
          </div>
        </div>

        {/* Team Status & Authorization Card */}
        <TeamStatusCard eligibility={result} />
      </div>
    </main>
  );
}
