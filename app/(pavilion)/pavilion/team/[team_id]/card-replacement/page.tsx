import Link from "next/link";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus } from "@/lib/teams/getTeamStatus";
import { LocationStatusGrid } from "@/components/pavilion/LocationStatusGrid";
import { CardReplacementForm } from "@/components/pavilion/CardReplacementForm";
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
      <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-8 text-center">
            <h1 className="text-xl font-black text-gray-900 mb-2">
              Team &apos;{decodedTeamId}&apos; Not Found
            </h1>
            <p className="text-sm text-gray-500 mb-6">
              No team record matching ID &quot;{decodedTeamId}&quot; exists.
            </p>
            <Link
              href="/pavilion"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wide shadow-xs transition-colors"
            >
              Back to Team Lookup
            </Link>
          </div>
        </div>
      </main>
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
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between">
          <Link
            href={`/pavilion/team/${encodeURIComponent(decodedTeamId)}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 hover:text-gray-900 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs hover:bg-gray-50 transition-colors"
          >
            <span>←</span>
            <span>Back to Team {decodedTeamId} Status</span>
          </Link>

          <form action={logout}>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-gray-100 text-gray-700 font-semibold text-xs border border-gray-200 shadow-2xs transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </form>
        </div>

        {/* Team Identity Summary */}
        <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-2xl font-extrabold text-blue-700 bg-blue-50 px-3 py-1 rounded-xl border border-blue-200">
              {teamStatus.team.team_id}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Route:
                </span>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-gray-100 text-gray-800">
                  {teamStatus.team.route}
                </span>
              </div>
              <p className="text-xs text-gray-600 mt-0.5">
                Current Stage:{" "}
                <span className="font-bold text-gray-900">
                  Stage {teamStatus.team.current_stage}
                </span>
              </p>
            </div>
          </div>

          <div className="text-xs text-gray-500">
            <span className="font-semibold text-gray-700">Members: </span>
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
    </main>
  );
}
