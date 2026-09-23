import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIST } from "@/lib/utils/time";
import { EventTimeline, type TimelineEvent } from "@/components/admin/EventTimeline";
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
    <main className="min-h-screen bg-gray-50/60 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/admin/teams"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
            >
              ← Back to Teams List
            </Link>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              Event History Timeline — Team {decodedTeamId}
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              Immutable chronological record of game attempts, stage transitions, completions, and manual corrections.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/admin/overrides?team_id=${decodedTeamId}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-2xs transition-colors"
            >
              <span>⚙</span> Apply State Override
            </Link>
            <Link
              href={`/pavilion/team/${decodedTeamId}`}
              className="inline-flex items-center px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-xs shadow-2xs transition-colors"
            >
              Pavilion Overview
            </Link>
          </div>
        </div>

        <EventTimeline events={events} teamId={decodedTeamId} />
      </div>
    </main>
  );
}
