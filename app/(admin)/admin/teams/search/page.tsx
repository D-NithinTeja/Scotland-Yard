import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TeamSearch } from "@/components/admin/TeamSearch";
import type { TeamData } from "@/components/admin/TeamTable";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Team Search & History — Scotland Yard Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminTeamSearchPage() {
  let teams: TeamData[] = [];

  try {
    const supabase = await createClient();
    let client = supabase;
    try {
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        client = createAdminClient();
      }
    } catch {
      client = supabase;
    }

    const { data } = await client
      .from("teams")
      .select("team_id, route, current_stage, finished_at, participant_1_name, participant_1_roll, participant_2_name, participant_2_roll, participant_3_name, participant_3_roll")
      .order("team_id", { ascending: true });

    if (data) {
      teams = data as TeamData[];
    }
  } catch (err) {
    console.error("Failed to load teams for search:", err);
  }

  return (
    <main className="min-h-screen bg-gray-50/60 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
            Team Lookup &amp; Audit Timeline
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Search across all participants and team IDs to inspect event history or apply manual corrections.
          </p>
        </div>

        <TeamSearch initialTeams={teams} />
      </div>
    </main>
  );
}
