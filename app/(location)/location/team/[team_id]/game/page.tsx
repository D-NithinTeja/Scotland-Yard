import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/getProfile";
import { AttemptRecorder } from "@/components/location/AttemptRecorder";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { getTeamDisplayName } from "@/lib/teams/teamName";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowLeft, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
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
    title: `In-Game Attempts — Team ${decodedId} — Location Operations`,
    description: `Record in-game attempts for Team ${decodedId}`,
  };
}

export default async function GameAttemptPage({
  params,
}: {
  params: Promise<{ team_id: string }>;
}) {
  const { team_id } = await params;
  const decodedTeamId = decodeURIComponent(team_id).trim().toUpperCase();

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
            You must have an assigned station to record game attempts.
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

  const supabase = await createClient();

  // 1. Fetch team
  const { data: team } = await supabase
    .from("teams")
    .select("team_id, team_name, participant_1_name, route, current_stage")
    .eq("team_id", decodedTeamId)
    .maybeSingle();

  if (!team) {
    redirect("/location");
  }

  // 2. Check if this is an active remedial visit
  const remedialQuery = supabase
    .from("remedial_assignments")
    .select("id, assigned_at, completed_at")
    .eq("team_id", decodedTeamId)
    .eq("remedial_location", stationCode);
  const { data: remedialAssignment } = typeof (remedialQuery as any).in === "function"
    ? await (remedialQuery as any).in("status", ["PENDING", "FAILED_BACK_TO_QUEUE"]).maybeSingle()
    : await (remedialQuery as any).eq("status", "PENDING").maybeSingle();

  const isRemedial = !!remedialAssignment;

  // 3. Count existing attempts for this visit
  let attemptsQuery = supabase
    .from("game_attempts")
    .select("id", { count: "exact", head: true })
    .eq("team_id", decodedTeamId)
    .eq("location_code", stationCode);

  if (isRemedial && (remedialAssignment?.completed_at || remedialAssignment?.assigned_at)) {
    attemptsQuery = attemptsQuery.gte(
      "created_at",
      remedialAssignment.completed_at || remedialAssignment.assigned_at
    );
  }

  const { count: priorAttemptsCount } = await attemptsQuery;
  let effectivePriorCount = priorAttemptsCount ?? 0;

  if (effectivePriorCount >= 3) {
    try {
      const { data: latestAttempt } = await supabase
        .from("game_attempts")
        .select("created_at")
        .eq("team_id", decodedTeamId)
        .eq("location_code", stationCode)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestAttempt?.created_at) {
        const timeSinceLastMs = Date.now() - new Date(latestAttempt.created_at).getTime();
        if (timeSinceLastMs > 15000) {
          effectivePriorCount = 0;
        }
      }
    } catch {
      // Ignore query error
    }
  }

  const initialAttemptNumber = Math.min(3, effectivePriorCount + 1);

  const stationName = LOCATION_NAMES[stationCode] || stationCode;

  const teamName = getTeamDisplayName(team);

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <Link
            href={`/location/team/${encodeURIComponent(decodedTeamId)}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            <span>Cancel & Back to Check-In</span>
          </Link>

          <form action={logout}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground hover:text-foreground h-8"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Sign out
            </Button>
          </form>
        </div>

        {/* Attempt Recorder Container */}
        <AttemptRecorder
          teamId={decodedTeamId}
          teamName={teamName}
          station={stationCode}
          stationName={stationName}
          currentStage={team.current_stage}
          initialAttemptNumber={initialAttemptNumber}
          isRemedial={isRemedial}
        />
      </div>
    </main>
  );
}
