import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus } from "@/lib/teams/getTeamStatus";
import { PavilionTeamStatus } from "@/components/pavilion/PavilionTeamStatus";
import { ArrowLeft, AlertCircle } from "lucide-react";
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
    title: `Team ${decodedId} Status — Pavilion Operations`,
    description: `Current operational status and progress for Team ${decodedId}`,
  };
}

export default async function PavilionTeamDetailPage({
  params,
}: {
  params: Promise<{ team_id: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const supabase = await createClient();
  const { data: teamStatus, error, notFound } = await fetchTeamStatus(
    supabase,
    decodedTeamId
  );

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* Top Back Action Bar */}
      <div className="flex items-center justify-between">
        <Link
          href="/pavilion"
          className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-card px-3.5 py-2 rounded-xl border border-border shadow-2xs hover:bg-muted/50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Team Lookup</span>
        </Link>
      </div>

      {/* 404 or Error State */}
      {notFound || !teamStatus ? (
        <div
          data-testid="team-not-found"
          className="bg-card rounded-2xl shadow-xs border border-border p-8 text-center"
        >
          <div className="w-12 h-12 bg-destructive/10 text-destructive rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-bold border border-destructive/20">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-black text-foreground mb-2">
            Team &apos;{decodedTeamId}&apos; Not Found
          </h1>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mb-6">
            {error
              ? `An error occurred while looking up this team: ${error}`
              : `No team record matching ID "${decodedTeamId}" exists in the database. Please verify the ID printed on their physical route card.`}
          </p>
          <Link
            href="/pavilion"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs tracking-wide shadow-xs hover:bg-primary/90 transition-colors"
          >
            Try Another Team ID
          </Link>
        </div>
      ) : (
        /* Success: Full Pavilion Team Status Screen */
        <PavilionTeamStatus statusResult={teamStatus} />
      )}
    </div>
  );
}

