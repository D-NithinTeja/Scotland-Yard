import Link from "next/link";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus } from "@/lib/teams/getTeamStatus";
import { PavilionTeamStatus } from "@/components/pavilion/PavilionTeamStatus";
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
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Navigation Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/pavilion"
            className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 hover:text-gray-900 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs hover:bg-gray-50 transition-colors"
          >
            <span>←</span>
            <span>Back to Team Lookup</span>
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

        {/* 404 or Error State */}
        {notFound || !teamStatus ? (
          <div
            data-testid="team-not-found"
            className="bg-white rounded-2xl shadow-xs border border-gray-200 p-8 text-center"
          >
            <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-bold border border-red-100">
              ✗
            </div>
            <h1 className="text-xl font-black text-gray-900 mb-2">
              Team &apos;{decodedTeamId}&apos; Not Found
            </h1>
            <p className="text-sm text-gray-500 max-w-md mx-auto mb-6">
              {error
                ? `An error occurred while looking up this team: ${error}`
                : `No team record matching ID "${decodedTeamId}" exists in the system. Please verify the ID printed on their physical route card.`}
            </p>
            <Link
              href="/pavilion"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs tracking-wide shadow-xs transition-colors"
            >
              Try Another Team ID
            </Link>
          </div>
        ) : (
          /* Success: Full Pavilion Team Status Screen */
          <PavilionTeamStatus statusResult={teamStatus} />
        )}
      </div>
    </main>
  );
}
