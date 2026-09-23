import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { fetchTeamStatus, ROUTE_STAGE_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { CardVerificationForm, type VerificationLocation } from "@/components/pavilion/CardVerificationForm";
import { toIST } from "@/lib/utils/time";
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
      <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-md mx-auto bg-white rounded-2xl shadow-xs border border-gray-200 p-8 text-center">
          <h1 className="text-xl font-black text-gray-900 mb-2">Team Not Found</h1>
          <p className="text-sm text-gray-500 mb-6">
            Team &apos;{decodedTeamId}&apos; does not exist.
          </p>
          <Link
            href="/pavilion"
            className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs"
          >
            Back to Team Lookup
          </Link>
        </div>
      </main>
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
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between">
          <Link
            href={`/pavilion/team/${encodeURIComponent(decodedTeamId)}`}
            className="inline-flex items-center gap-2 text-xs font-bold text-gray-600 hover:text-gray-900 bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs hover:bg-gray-50 transition-colors"
          >
            <span>←</span>
            <span>Back to Team Overview</span>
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

        {/* Card Verification Form Component */}
        <CardVerificationForm
          teamId={decodedTeamId}
          stageNumber={stageNumber}
          locations={verificationLocations}
        />
      </div>
    </main>
  );
}
