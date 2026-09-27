import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus, ROUTE_STAGE_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { CardVerificationForm, type VerificationLocation } from "@/components/pavilion/CardVerificationForm";
import { toIST } from "@/lib/utils/time";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ team_id: string; stage: string }>;
}): Promise<Metadata> {
  const { team_id, stage } = await params;
  const decodedId = decodeURIComponent(team_id).trim().toUpperCase();
  return {
    title: `Release Stage ${stage} — Team ${decodedId} — Pavilion Operations`,
    description: `Card verification and release for Team ${decodedId}`,
  };
}

export default async function StageReleasePage({
  params,
}: {
  params: Promise<{ team_id: string; stage: string }>;
}) {
  const { team_id, stage } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();
  const stageNumber = parseInt(stage, 10);

  if (!Number.isInteger(stageNumber) || stageNumber < 1 || stageNumber > 3) {
    redirect(`/pavilion/team/${encodeURIComponent(decodedTeamId)}`);
  }

  const supabase = await createClient();
  const { data: teamStatus, notFound } = await fetchTeamStatus(
    supabase,
    decodedTeamId
  );

  if (notFound || !teamStatus) {
    return (
      <div className="w-full max-w-md mx-auto p-4 sm:p-6 text-center">
        <div className="bg-card rounded-2xl shadow-xs border border-border p-8">
          <h1 className="text-xl font-black text-foreground mb-2">Team Not Found</h1>
          <p className="text-xs text-muted-foreground mb-6">
            Team &apos;{decodedTeamId}&apos; does not exist.
          </p>
          <Link
            href="/pavilion"
            className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs"
          >
            Back to Team Lookup
          </Link>
        </div>
      </div>
    );
  }

  const { team, locations, location_details } = teamStatus;

  // Lookup required locations for this stage
  const stageCodes = ROUTE_STAGE_LOCATIONS[team.route]?.[stageNumber] || [];

  const verificationLocations: VerificationLocation[] = stageCodes.map((code: LocationCode) => ({
    location_code: code,
    location_name: LOCATION_NAMES[code] || code,
    is_db_complete: locations[code] === "NORMAL_COMPLETE",
    completed_at_ist: location_details?.[code]?.completed_at
      ? toIST(location_details[code].completed_at)
      : null,
  }));

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* Top Back Action Bar */}
      <div className="flex items-center justify-between">
        <Link
          href={`/pavilion/team/${encodeURIComponent(decodedTeamId)}`}
          className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-card px-3.5 py-2 rounded-xl border border-border shadow-2xs hover:bg-muted/50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Team Overview</span>
        </Link>
      </div>

      {/* Card Verification Form Component */}
      <CardVerificationForm
        teamId={decodedTeamId}
        stageNumber={stageNumber}
        locations={verificationLocations}
      />
    </div>
  );
}

