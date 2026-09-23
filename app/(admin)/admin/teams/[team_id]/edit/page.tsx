import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TeamForm } from "@/components/admin/TeamForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Edit Team — Scotland Yard Operations",
};

export const dynamic = "force-dynamic";

interface EditTeamPageProps {
  params: Promise<{ team_id: string }>;
}

export default async function EditTeamPage({ params }: EditTeamPageProps) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).toUpperCase();

  let team: any = null;

  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("teams")
      .select("*")
      .eq("team_id", decodedTeamId)
      .single();

    team = data;
  } catch {
    // DB error
  }

  if (!team) {
    // If not found in live DB
    return (
      <main className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <Link
              href="/admin/teams"
              className="text-sm font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
            >
              ← Back to Teams List
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">Team Not Found</h1>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center text-gray-500">
            Could not find team with ID <strong className="text-gray-900">{decodedTeamId}</strong>.
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin/teams"
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
          >
            ← Back to Teams List
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">
            Edit Team {team.team_id}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Update participant names or roll numbers. Team ID and route are permanent.
          </p>
        </div>

        <TeamForm
          mode="edit"
          initialData={{
            team_id: team.team_id,
            route: team.route,
            participant_1_name: team.participant_1_name,
            participant_1_roll: team.participant_1_roll,
            participant_2_name: team.participant_2_name,
            participant_2_roll: team.participant_2_roll,
            participant_3_name: team.participant_3_name,
            participant_3_roll: team.participant_3_roll,
          }}
        />
      </div>
    </main>
  );
}
