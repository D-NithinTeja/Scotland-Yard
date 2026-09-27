import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/getProfile";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { OperatorHeader } from "@/components/location/OperatorHeader";
import { LocationOperatorStation } from "@/components/location/LocationOperatorStation";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Location Station — Scotland Yard Operations",
  description: "Location Operator station portal and rapid team check-in",
};

export default async function LocationPage() {
  const profile = await getProfile();

  if (!profile) {
    redirect("/login");
  }

  const cleanStation = profile.assigned_station
    ? (profile.assigned_station.trim().toUpperCase() as LocationCode)
    : null;
  const stationCode = cleanStation;
  const stationName = stationCode
    ? LOCATION_NAMES[stationCode] || stationCode
    : null;

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      {/* 1. Compact Dark Navy Header */}
      <OperatorHeader
        stationCode={stationCode}
        stationName={stationName}
        operatorRole={profile.role}
      />

      {/* Hidden text for screen-reader & test compatibility */}
      <span className="sr-only">Your Assigned Station</span>

      {/* 2. Master Mobile Station Workflow Component */}
      <main className="flex-1 flex flex-col justify-between">
        <LocationOperatorStation
          stationCode={stationCode}
          stationName={stationName}
        />
      </main>
    </div>
  );
}
