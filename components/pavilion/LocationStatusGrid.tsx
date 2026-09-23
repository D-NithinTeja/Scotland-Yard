"use client";

import {
  ALL_LOCATIONS,
  type LocationCode,
  type LocationCompletionStatus,
  type LocationDetail,
  type PendingRemedial,
} from "@/lib/teams/getTeamStatus";
import { toISTTime } from "@/lib/utils/time";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export const LOCATION_NAMES: Record<LocationCode, string> = {
  A1: "STEP",
  A2: "Student Activity Centre (SAC)",
  B1: "LHC-D",
  B2: "New Sports Complex",
  C1: "CSE Department",
  C2: "Silver Jubilee Auditorium (SJA)",
};

export interface LocationStatusGridProps {
  locations: Record<LocationCode, LocationCompletionStatus>;
  locationDetails?: Record<LocationCode, LocationDetail>;
  pendingRemedials?: PendingRemedial[];
  route?: "WHITE" | "MILK" | "DARK";
}

export function LocationStatusGrid({
  locations,
  locationDetails,
  pendingRemedials = [],
}: LocationStatusGridProps) {
  return (
    <Card className="shadow-xs">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div>
            <CardTitle className="text-lg font-bold">
              Game Stations Status (6 Locations)
            </CardTitle>
            <CardDescription className="text-xs">
              Database-verified completions across all campus locations.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ALL_LOCATIONS.map((code) => {
            const status = locations[code] || "NOT_COMPLETE";
            const details = locationDetails?.[code];
            const hasPendingRemedial = pendingRemedials.some(
              (r) => r.failed_location === code && r.status === "PENDING"
            );
            const isRemedialTarget = pendingRemedials.some(
              (r) => r.remedial_location === code && r.status === "PENDING"
            );

            let borderClass = "border-border bg-card";
            let badge = (
              <Badge variant="outline" className="text-muted-foreground gap-1">
                <XCircle className="h-3 w-3" aria-hidden="true" />
                <span>NOT COMPLETE ✗</span>
              </Badge>
            );

            if (status === "NORMAL_COMPLETE") {
              borderClass = "border-emerald-500/30 bg-emerald-500/5";
              badge = (
                <Badge variant="success" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>COMPLETE ✓</span>
                </Badge>
              );
            } else if (hasPendingRemedial) {
              borderClass = "border-amber-500/30 bg-amber-500/5";
              badge = (
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  <span>REMEDIAL PENDING ⚠</span>
                </Badge>
              );
            } else if (status === "REMEDIAL_COMPLETE") {
              borderClass = "border-blue-500/30 bg-blue-500/5";
              badge = (
                <Badge variant="secondary" className="gap-1 text-primary">
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>REMEDIAL COMPLETE ✓</span>
                </Badge>
              );
            }

            return (
              <div
                key={code}
                data-testid={`location-card-${code}`}
                className={cn("p-4 rounded-xl border transition-colors space-y-2", borderClass)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm bg-muted px-2 py-0.5 rounded border border-border">
                      {code}
                    </span>
                    <span className="text-xs font-semibold text-foreground line-clamp-1">
                      {LOCATION_NAMES[code]}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>{badge}</div>

                  {details?.completed_at && (
                    <span className="text-2xs font-mono text-muted-foreground tabular-nums">
                      {toISTTime(details.completed_at)} IST
                    </span>
                  )}
                </div>

                {isRemedialTarget && (
                  <div className="pt-1">
                    <Badge variant="outline" className="text-2xs font-medium text-primary border-primary/30 w-full justify-center">
                      Assigned Remedial Station
                    </Badge>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
