import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/getProfile";
import { fetchAndCheckEligibility } from "@/lib/eligibility/checkEligibility";
import { TeamStatusCard } from "@/components/location/TeamStatusCard";
import { OperatorHeader } from "@/components/location/OperatorHeader";
import { OperatorRulesDrawer } from "@/components/location/OperatorRulesDrawer";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { buttonVariants } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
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
      <div className="min-h-dvh flex flex-col bg-background text-foreground">
        <OperatorHeader
          stationCode={null}
          stationName={null}
          operatorRole={profile.role}
        />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card rounded-2xl shadow-xs border border-border p-6 text-center space-y-4">
            <h1 className="text-xl font-bold text-foreground">
              No Station Assigned
            </h1>
            <p className="text-xs text-muted-foreground">
              Your operator account must be assigned to an active station to check teams.
            </p>
            <Link
              href="/location"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
            >
              Back to Station Portal
            </Link>
          </div>
        </main>
      </div>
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
    <div className="min-h-dvh flex flex-col justify-between bg-background text-foreground">
      {/* Compact Dark Navy Header */}
      <OperatorHeader
        stationCode={stationCode}
        stationName={stationName}
        operatorRole={profile.role}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-md w-full mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-1">
          <Link
            href="/location"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 text-xs gap-1")}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Check Another Team</span>
          </Link>
          <span className="text-2xs font-mono font-bold text-muted-foreground">
            Station {stationCode}
          </span>
        </div>

        {/* Team Status Card */}
        <TeamStatusCard eligibility={result} />
      </main>

      {/* Fixed/Sticky Bottom Rules */}
      <OperatorRulesDrawer />
    </div>
  );
}
