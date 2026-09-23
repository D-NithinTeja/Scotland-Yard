import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/getProfile";
import { getTeamDisplayName } from "@/lib/teams/teamName";
import { UndoActionButton } from "@/components/location/UndoActionButton";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, ArrowLeft, LogOut } from "lucide-react";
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
    title: `Attempts Exhausted (Stage 1) — Team ${decodedId} — Location Operations`,
    description: `Stage 1 attempt exhausted notice for Team ${decodedId}`,
  };
}

export default async function Stage1FailPage({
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
  const stationName = stationCode ? LOCATION_NAMES[stationCode] || stationCode : "Current Station";

  let teamName: string | null = null;
  try {
    const supabase = await createClient();
    const { data: team } = await supabase
      .from("teams")
      .select("team_id, team_name, participant_1_name")
      .eq("team_id", decodedTeamId)
      .maybeSingle();

    teamName = team ? getTeamDisplayName(team) : null;
  } catch {
    // Graceful fallback when executed in test environments without cookies() request store
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/location"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Back to Station Home
          </Link>
          <form action={logout}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="text-xs"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Sign out
            </Button>
          </form>
        </div>

        <Card className="p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 bg-amber-500/15 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h1
              data-testid="stage1-fail-heading"
              className="text-xl sm:text-2xl font-bold text-foreground tracking-tight"
            >
              ATTEMPTS EXHAUSTED — {stationCode ? `${stationCode} (${stationName})` : "Station"} remains incomplete.
            </h1>

            <p className="text-sm text-muted-foreground">
              Team <span className="font-mono font-bold text-foreground">{decodedTeamId}</span>
              {teamName && <span className="text-foreground"> ({teamName})</span>} has used all attempts.
            </p>
          </div>

          <Alert variant="warning" className="text-left">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle className="text-2xs font-bold uppercase tracking-wider">
              Stage 1 Re-Queue Notice (RULE-013 / RULE-014)
            </AlertTitle>
            <AlertDescription className="space-y-1 text-xs mt-1">
              <p className="font-semibold" data-testid="stage1-requeue-message">
                Team may re-queue here or attempt other Stage 1 location.
              </p>
              <p className="opacity-80 text-2xs">
                No remedial assignments are issued during Stage 1. Direct the team to either re-join the queue or proceed to their other assigned Stage 1 station.
              </p>
            </AlertDescription>
          </Alert>

          <div className="pt-2 space-y-3">
            <Link
              href="/location"
              data-testid="done-button"
              className={cn(
                buttonVariants({ variant: "default", size: "lg" }),
                "w-full h-11 text-sm font-bold tracking-wide justify-center"
              )}
            >
              DONE
            </Link>

            {stationCode && (
              <div className="flex justify-center pt-1">
                <UndoActionButton
                  teamId={decodedTeamId}
                  actionToUndo="FAIL"
                  stationCode={stationCode}
                  label="Accidental fail? Undo this action"
                  redirectUrl={`/location/team/${encodeURIComponent(decodedTeamId)}`}
                />
              </div>
            )}
          </div>
        </Card>
      </div>
    </main>
  );
}
