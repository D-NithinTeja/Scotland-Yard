import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDashboardStats, type DashboardStats } from "@/lib/admin/getDashboardStats";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Operations Dashboard — Scotland Yard Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  let initialStats: DashboardStats = {
    total_teams: 0,
    by_route: { WHITE: 0, MILK: 0, DARK: 0 },
    by_stage: { stage_1: 0, stage_2: 0, stage_3: 0, finished: 0 },
    remedial_count: 0,
    finished_count: 0,
    unresolved_anomalies: 0,
    card_replacements_count: 0,
    finish_order: [],
    recent_completions: [],
    recent_failures: [],
    generated_at: new Date().toISOString(),
    generated_at_ist: "",
  };

  try {
    const supabase = await createClient();
    let queryClient = supabase;
    try {
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        queryClient = createAdminClient();
      }
    } catch {
      queryClient = supabase;
    }

    initialStats = await getDashboardStats(queryClient);
  } catch (err) {
    console.error("Failed to load initial dashboard stats:", err);
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-7xl mx-auto">
        <AdminDashboardClient initialStats={initialStats} />
      </div>
    </main>
  );
}
