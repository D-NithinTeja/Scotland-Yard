import { redirect } from "next/navigation";
import { logout } from "@/app/(auth)/login/actions";
import { getProfile } from "@/lib/auth/getProfile";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { TeamIdInput } from "@/components/location/TeamIdInput";
import { StationSwitcher } from "@/components/location/StationSwitcher";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, LogOut, CheckSquare } from "lucide-react";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Location Station — Scotland Yard Operations",
  description: "Location Operator station portal and team check-in",
};

export default async function LocationPage() {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  const stationCode = profile.assigned_station as LocationCode | null;
  const stationName = stationCode
    ? LOCATION_NAMES[stationCode] || stationCode
    : null;

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Scotland Yard
            </span>
            <p className="text-xs text-primary font-semibold mt-0.5">
              Role: Location Operator
            </p>
          </div>

          <form action={logout}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="text-xs"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Sign out
            </Button>
          </form>
        </div>

        {/* Assigned Station Banner & Switcher */}
        <StationSwitcher
          currentStation={stationCode}
          currentStationName={stationName}
        />

        {/* Team Check-in Card */}
        <Card className="shadow-xs">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-bold">Team Check-In</CardTitle>
            <CardDescription className="text-xs">
              Enter the Team ID to verify eligibility, view previous attempts,
              or record a new game attempt.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TeamIdInput />
          </CardContent>
        </Card>

        {/* Station Operator Checklist */}
        <div className="rounded-xl border border-border bg-muted/50 p-5 text-xs text-muted-foreground space-y-2">
          <p className="font-semibold text-foreground uppercase tracking-wider text-2xs flex items-center gap-1.5">
            <CheckSquare
              className="h-3.5 w-3.5 text-primary"
              aria-hidden="true"
            />
            Operator Verification Rules:
          </p>
          <ul className="space-y-1.5 list-disc list-inside">
            <li>Ask the team for their physical route card.</li>
            <li>Verify all 3 members are present at the station.</li>
            <li>
              Check for pending remedial requirements before letting them play.
            </li>
            <li>
              Each team is permitted a maximum of 3 attempts at this station.
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
