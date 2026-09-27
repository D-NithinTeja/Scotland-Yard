import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIST } from "@/lib/utils/time";
import { EventTimeline, type TimelineEvent } from "@/components/admin/EventTimeline";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Sliders, Building2 } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Team Audit History Timeline — Scotland Yard Admin",
};

export const dynamic = "force-dynamic";

interface TeamHistoryPageProps {
  params: Promise<{ team_id: string }>;
}

export default async function TeamHistoryPage({ params }: TeamHistoryPageProps) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).toUpperCase();

  let events: TimelineEvent[] = [];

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
      .from("audit_log")
      .select("id, actor_id, action, team_id, location_code, old_state, new_state, metadata, created_at")
      .eq("team_id", decodedTeamId)
      .order("created_at", { ascending: true });

    if (data) {
      events = data.map((e: any) => ({
        id: e.id,
        actor_id: e.actor_id,
        action: e.action,
        team_id: e.team_id,
        location_code: e.location_code,
        old_state: e.old_state,
        new_state: e.new_state,
        metadata: e.metadata,
        created_at: e.created_at,
        created_at_ist: toIST(e.created_at),
      }));
    }
  } catch (err) {
    console.error("Failed to load audit history for team:", err);
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-5xl mx-auto space-y-6">
        <AdminPageHeader
          title={`Event History Timeline — Team ${decodedTeamId}`}
          description="Immutable chronological record of game attempts, stage transitions, completions, and manual corrections."
          backHref="/admin/teams"
          backLabel="Back to Teams List"
        >
          <Button asChild size="sm" className="gap-1.5 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white">
            <Link href={`/admin/overrides?team_id=${decodedTeamId}`}>
              <Sliders className="h-3.5 w-3.5" />
              Apply State Override
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs font-medium">
            <Link href={`/pavilion/team/${decodedTeamId}`}>
              <Building2 className="h-3.5 w-3.5" />
              Pavilion Overview
            </Link>
          </Button>
        </AdminPageHeader>

        <EventTimeline events={events} teamId={decodedTeamId} />
      </div>
    </main>
  );
}
