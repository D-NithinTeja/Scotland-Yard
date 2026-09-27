import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus } from "@/lib/teams/getTeamStatus";
import { LocationStatusGrid } from "@/components/pavilion/LocationStatusGrid";
import { CardReplacementForm } from "@/components/pavilion/CardReplacementForm";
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
    title: `Issue Replacement Card — Team ${decodedId} — Pavilion Operations`,
    description: `Issue replacement route card and inspect digital status for Team ${decodedId}`,
  };
}

export default async function CardReplacementPage({
  params,
}: {
  params: Promise<{ team_id: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const supabase = await createClient();

  // 1. Fetch team progress and identity
  const { data: teamStatus, notFound } = await fetchTeamStatus(
    supabase,
    decodedTeamId
  );

  if (notFound || !teamStatus) {
    return (
      <div className="w-full max-w-md mx-auto p-4 sm:p-6 text-center">
        <div className="bg-card rounded-2xl shadow-xs border border-border p-8">
          <h1 className="text-xl font-black text-foreground mb-2">
            Team &apos;{decodedTeamId}&apos; Not Found
          </h1>
          <p className="text-xs text-muted-foreground mb-6">
            No team record matching ID &quot;{decodedTeamId}&quot; exists.
          </p>
          <Link
            href="/pavilion"
            className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs tracking-wide shadow-xs"
          >
            Back to Team Lookup
          </Link>
        </div>
      </div>
    );
  }

  // 2. Fetch existing replacement cards for this team
  const { data: previousReplacements } = await supabase
    .from("card_replacements")
    .select("id, replacement_number, reason, issued_at, issued_by")
    .eq("team_id", decodedTeamId)
    .order("replacement_number", { ascending: true });

  const nextReplacementNumber = (previousReplacements?.length ?? 0) + 1;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* Navigation Bar */}
      <div className="flex items-center justify-between">
        <Link
          href={`/pavilion/team/${encodeURIComponent(decodedTeamId)}`}
          className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-card px-3.5 py-2 rounded-xl border border-border shadow-2xs hover:bg-muted/50 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Team {decodedTeamId} Status</span>
        </Link>
      </div>

      {/* Team Identity Summary */}
      <div className="bg-card rounded-2xl shadow-xs border border-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-black text-primary bg-primary/10 px-3 py-1 rounded-xl border border-primary/20">
            {teamStatus.team.team_id}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                Route:
              </span>
              <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-muted text-foreground border border-border">
                {teamStatus.team.route}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Current Stage:{" "}
              <span className="font-bold text-foreground">
                Stage {teamStatus.team.current_stage}
              </span>
            </p>
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Members: </span>
          {teamStatus.team.participants.map((p) => p.name).join(", ")}
        </div>
      </div>

      {/* Full Digital Progress Grid (6 Locations) */}
      <LocationStatusGrid
        locations={teamStatus.locations}
        locationDetails={teamStatus.location_details}
        pendingRemedials={teamStatus.pending_remedials}
        route={teamStatus.team.route}
      />

      {/* Replacement Issuance Form */}
      <CardReplacementForm
        teamId={decodedTeamId}
        nextReplacementNumber={nextReplacementNumber}
        initialReplacements={previousReplacements || []}
      />
    </div>
  );
}

