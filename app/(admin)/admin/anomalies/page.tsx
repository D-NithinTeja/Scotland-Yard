import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toIST } from "@/lib/utils/time";
import { AnomalyFlagList, type AnomalyFlagItem } from "@/components/admin/AnomalyFlagList";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operational Anomaly Flags — Scotland Yard Admin",
};

export const dynamic = "force-dynamic";

export default async function AdminAnomaliesPage() {
  let flags: AnomalyFlagItem[] = [];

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
      .from("anomaly_flags")
      .select("id, team_id, anomaly_type, description, detected_at, resolved, resolved_by, resolved_at")
      .order("detected_at", { ascending: false });

    if (data) {
      flags = data.map((f: any) => ({
        id: f.id,
        team_id: f.team_id,
        anomaly_type: f.anomaly_type,
        description: f.description,
        detected_at: f.detected_at,
        detected_at_ist: toIST(f.detected_at),
        resolved: f.resolved,
        resolved_by: f.resolved_by,
        resolved_at: f.resolved_at,
        resolved_at_ist: f.resolved_at ? toIST(f.resolved_at) : null,
      }));
    }
  } catch (err) {
    console.error("Failed to load anomaly flags:", err);
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin"
            className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Admin Dashboard
          </Link>
          <h1 className="text-xl font-bold tracking-tight">
            Anomaly Detection &amp; Review
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Automated event rule monitoring. Flags notify operators for verification without auto-disqualifying teams.
          </p>
        </div>

        <AnomalyFlagList initialFlags={flags} />
      </div>
    </main>
  );
}
