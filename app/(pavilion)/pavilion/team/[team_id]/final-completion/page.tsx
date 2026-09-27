import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus, ROUTE_STAGE_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LocationStatusGrid, LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { FinalCompletionCard } from "@/components/pavilion/FinalCompletionCard";
import type { VerificationLocation } from "@/components/pavilion/CardVerificationForm";
import { toIST } from "@/lib/utils/time";
import { ArrowLeft } from "lucide-react";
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
    title: `Record Final Completion — Team ${decodedId} — Pavilion Operations`,
    description: `Official event finish recording for Team ${decodedId}`,
  };
}

export default async function FinalCompletionPage({
  params,
}: {
  params: Promise<{ team_id: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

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

  const { team, locations, location_details, pending_remedials, stage_state } =
    teamStatus;

  // Acceptance criterion: Can only reach this screen if Stage 3 is complete
  const canFinalize =
    team.current_stage === 3 && stage_state.is_stage_complete;

  if (!canFinalize && !team.finished_at) {
    redirect(`/pavilion/team/${encodeURIComponent(decodedTeamId)}`);
  }

  // Stage 3 required locations
  const stage3Codes = ROUTE_STAGE_LOCATIONS[team.route]?.[3] || [];
  const stage3Locations: VerificationLocation[] = stage3Codes.map(
    (code: LocationCode) => ({
      location_code: code,
      location_name: LOCATION_NAMES[code] || code,
      is_db_complete: locations[code] === "NORMAL_COMPLETE",
      completed_at_ist: location_details?.[code]?.completed_at
        ? toIST(location_details[code].completed_at)
        : null,
    })
  );

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* Navigation Bar */}
      <div className="flex items-center justify-between">
        <Link
          href={`/pavilion/team/${encodeURIComponent(decodedTeamId)}`}
          className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-card px-3.5 py-2 rounded-xl border border-border shadow-2xs hover:bg-muted/50 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Team Overview</span>
        </Link>
      </div>

      {/* 6-Location Progress Grid */}
      <div className="bg-card rounded-2xl shadow-xs border border-border p-5 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Full 6-Location Progress Overview
        </h2>
        <LocationStatusGrid
          locations={locations}
          locationDetails={location_details}
          pendingRemedials={pending_remedials}
          route={team.route}
        />
      </div>

      {/* Final Completion Card */}
      <FinalCompletionCard
        teamId={decodedTeamId}
        stage3Locations={stage3Locations}
        initialFinishedAt={team.finished_at}
        initialFinishedAtIst={team.finished_at ? toIST(team.finished_at) : null}
      />
    </div>
  );
}

