import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { getProfile } from "@/lib/auth/getProfile";
import { PassConfirmCard } from "@/components/location/PassConfirmCard";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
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
    title: `Pass Confirmed — Team ${decodedId} — Location Operations`,
    description: `Official pass confirmation and sticker issuance for Team ${decodedId}`,
  };
}

export default async function PassConfirmPage({
  params,
  searchParams,
}: {
  params: Promise<{ team_id: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

  const { type } = await searchParams;
  const completionType =
    type?.toUpperCase() === "REMEDIAL" ? "REMEDIAL" : "NORMAL";

  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  const stationCode = (profile.assigned_station as LocationCode) || null;

  if (!stationCode) {
    return (
      <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-xs border border-gray-200 p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900 mb-2">No Station Assigned</h1>
          <p className="text-sm text-gray-500 mb-4">
            You must have an assigned station to record completions.
          </p>
          <Link
            href="/location"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
          >
            Back to Home
          </Link>
        </div>
      </main>
    );
  }

  const stationName = LOCATION_NAMES[stationCode] || "Official Station";

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Top bar with Station branding and Back/Done navigation */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/location"
              className="text-xs font-bold text-gray-500 hover:text-gray-900 transition-colors"
            >
              ← Station Home
            </Link>
            <span className="text-gray-300">/</span>
            <span className="text-xs font-bold text-gray-700">
              {stationCode} — {stationName}
            </span>
          </div>

          <form action={logout}>
            <button
              type="submit"
              className="text-xs text-gray-500 hover:text-red-600 font-semibold transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </form>
        </header>

        {/* Pass Confirmation & Sticker Prompt Card */}
        <PassConfirmCard
          teamId={decodedTeamId}
          stationCode={stationCode}
          stationName={stationName}
          completionType={completionType}
        />
      </div>
    </main>
  );
}
