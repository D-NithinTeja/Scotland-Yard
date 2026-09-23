import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { TeamTable, type TeamData } from "@/components/admin/TeamTable";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Upload, Plus } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Team Management — Scotland Yard Operations",
};

export const dynamic = "force-dynamic";

export default async function AdminTeamsPage() {
  let teams: TeamData[] = [];

  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("teams")
      .select(
        "team_id, route, current_stage, finished_at, participant_1_name, participant_1_roll, participant_2_name, participant_2_roll, participant_3_name, participant_3_roll, created_at"
      )
      .order("team_id", { ascending: true });

    if (data) {
      teams = data as TeamData[];
    }
  } catch {
    // If not connected to live DB in dev or testing, fallback to empty array
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Admin Dashboard
            </Link>
            <h1 className="text-xl font-bold tracking-tight">
              Team Management
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              View and manage all registered teams, track progress across stages, or add/import teams.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs font-medium">
              <Link href="/admin/teams/import">
                <Upload className="h-3.5 w-3.5" />
                Import CSV
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5 text-xs font-semibold">
              <Link href="/admin/teams/new">
                <Plus className="h-3.5 w-3.5" />
                Add Team
              </Link>
            </Button>
          </div>
        </div>

        {/* Team Table Component */}
        <TeamTable initialTeams={teams} />
      </div>
    </main>
  );
}
