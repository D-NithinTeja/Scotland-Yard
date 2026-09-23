"use client";

import { AlertTriangle } from "lucide-react";
import type { PendingRemedial, LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export interface RemedialAlertProps {
  pendingRemedials: PendingRemedial[];
}

export function RemedialAlert({ pendingRemedials }: RemedialAlertProps) {
  if (!pendingRemedials || pendingRemedials.length === 0) {
    return null;
  }

  return (
    <Alert
      variant="warning"
      data-testid="remedial-alert"
      className="space-y-3 p-4 sm:p-5"
    >
      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      <AlertTitle className="text-xs font-bold uppercase tracking-wider">
        Pending Remedial Task Recorded
      </AlertTitle>

      <AlertDescription className="space-y-2">
        <div className="space-y-2 pt-1">
          {pendingRemedials.map((r, i) => {
            const failedName =
              LOCATION_NAMES[r.failed_location as LocationCode] ||
              r.failed_location;
            const remedialName =
              LOCATION_NAMES[r.remedial_location as LocationCode] ||
              r.remedial_location;

            return (
              <div
                key={r.id || i}
                data-testid={`remedial-item-${i}`}
                className="text-xs p-3 rounded-lg bg-background/80 border border-amber-500/20"
              >
                <p>
                  Team exhausted attempts at{" "}
                  <strong className="font-semibold underline">
                    {r.failed_location} ({failedName})
                  </strong>
                  .
                </p>
                <p className="mt-1">
                  Assigned remedial location:{" "}
                  <strong className="font-semibold underline">
                    {r.remedial_location} ({remedialName})
                  </strong>
                  .
                </p>
              </div>
            );
          })}
        </div>

        <p className="text-2xs opacity-80 italic pt-1">
          Note: Pending remedial task does not block eligible play at this station.
        </p>
      </AlertDescription>
    </Alert>
  );
}
