import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TeamForm } from "@/components/admin/TeamForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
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
      <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
        <div className="max-w-3xl mx-auto space-y-6">
          <AdminPageHeader
            title="Team Not Found"
            backHref="/admin/teams"
            backLabel="Back to Teams List"
          />
          <div className="bg-card rounded-2xl shadow-xs border border-border p-8 text-center text-muted-foreground">
            Could not find team with ID <strong className="text-foreground">{decodedTeamId}</strong>.
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-3xl mx-auto space-y-6">
        <AdminPageHeader
          title={`Edit Team ${team.team_id}`}
          description="Update participant names or roll numbers. Team ID and route are permanent."
          backHref="/admin/teams"
          backLabel="Back to Teams List"
          badge={`Route ${team.route}`}
        />

        <TeamForm
          mode="edit"
          initialData={{
            team_id: team.team_id,
            team_name: team.team_name,
            captain_phone: team.captain_phone,
            captain_email: team.captain_email,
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
