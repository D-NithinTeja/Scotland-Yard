"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, AlertCircle, Loader2, ArrowLeft } from "lucide-react";
import { UndoActionButton } from "./UndoActionButton";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export interface RemedialFailCardProps {
  teamId: string;
  teamName?: string | null;
  stationCode: LocationCode;
  stationName: string;
  initialFailedLocation?: LocationCode;
  onDone?: () => void;
}

export function RemedialFailCard({
  teamId,
  teamName,
  stationCode,
  stationName,
  initialFailedLocation,
  onDone,
}: RemedialFailCardProps) {
  const router = useRouter();

  const [failedLocation, setFailedLocation] = useState<LocationCode | null>(
    initialFailedLocation || null
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialFailedLocation);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const hasSubmittedRef = useRef(false);

  const recordRemedialFail = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/location/remedial-fail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: teamId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to record remedial failure.");
      }

      setFailedLocation(data.failed_location as LocationCode);
    } catch (err: any) {
      setError(
        err instanceof Error
          ? err.message
          : "Error recording remedial failure. Please retry."
      );
    } finally {
      setIsLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    if (initialFailedLocation) {
      setFailedLocation(initialFailedLocation);
      setIsLoading(false);
      return;
    }

    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    recordRemedialFail();
  }, [initialFailedLocation, recordRemedialFail]);

  const handleRetry = () => {
    hasSubmittedRef.current = false;
    recordRemedialFail();
  };

  const handleDone = () => {
    setIsFinishing(true);
    if (onDone) {
      onDone();
    } else {
      router.push("/location");
    }
  };

  const failedLocationName = failedLocation
    ? LOCATION_NAMES[failedLocation] || failedLocation
    : "";

  return (
    <Card
      data-testid="remedial-fail-card"
      className="max-w-lg mx-auto shadow-sm"
    >
      <CardHeader className="pb-4 border-b border-border">
        {/* 1. Header Information */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Team Check-In
            </span>
            <div className="flex flex-col">
              <span className="font-mono text-2xl font-bold text-foreground">
                {teamId}
              </span>
              {teamName && (
                <span className="text-xs font-medium text-muted-foreground">
                  {teamName}
                </span>
              )}
            </div>
          </div>
          <div className="text-right">
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Remedial Station
            </span>
            <span className="text-sm font-semibold text-foreground">
              {stationCode} — {stationName}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {/* 2. Loading State */}
        {isLoading && (
          <div
            data-testid="loading-state"
            role="status"
            aria-live="polite"
            className="text-center py-8 space-y-3"
          >
            <Loader2 className="h-8 w-8 animate-spin text-destructive mx-auto motion-reduce:animate-none" />
            <p className="text-sm font-semibold text-foreground">
              Recording remedial failure on server...
            </p>
          </div>
        )}

        {/* 3. Error State */}
        {!isLoading && error && (
          <Alert variant="destructive" data-testid="error-state" className="space-y-2">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Error recording failure</h2>
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </div>
            <div className="pt-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                data-testid="retry-button"
                onClick={handleRetry}
              >
                Retry
              </Button>
            </div>
          </Alert>
        )}

        {/* 4. Success State */}
        {!isLoading && failedLocation && (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <div
                aria-hidden="true"
                className="w-12 h-12 bg-destructive/15 text-destructive rounded-full flex items-center justify-center mx-auto"
              >
                <AlertTriangle className="h-7 w-7" />
              </div>

              <h1
                data-testid="remedial-fail-heading"
                className="text-xl font-bold text-destructive tracking-tight"
              >
                REMEDIAL TASK FAILED — Return to queue for {failedLocation} ({failedLocationName})
              </h1>

              <p className="text-xs text-muted-foreground">
                Team has exhausted all 3 attempts at this remedial station.
              </p>
            </div>

            {/* Volunteer Instructions */}
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-center space-y-1.5 text-amber-950 dark:text-amber-200">
              <span className="text-2xs font-bold uppercase tracking-wider block text-amber-800 dark:text-amber-300">
                Instructions for Volunteer (RULE-019)
              </span>
              <p
                data-testid="return-instruction"
                className="text-sm font-bold"
              >
                Direct team back to {failedLocation} ({failedLocationName}) to re-join queue.
              </p>
              <p className="text-2xs opacity-80">
                No nested remedial task is assigned. Team must return to their original failed station.
              </p>
            </div>

            {/* Action button & Undo */}
            <div className="pt-2 space-y-3">
              <Button
                type="button"
                data-testid="done-button"
                onClick={handleDone}
                disabled={isFinishing}
                size="lg"
                className="w-full h-11 text-sm font-bold tracking-wide cursor-pointer"
              >
                {isFinishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                    FINISHING…
                  </>
                ) : (
                  "DONE"
                )}
              </Button>

              <div className="flex justify-center pt-1">
                <UndoActionButton
                  teamId={teamId}
                  actionToUndo="FAIL"
                  stationCode={stationCode}
                  label="Accidental fail? Undo this action"
                  redirectUrl={`/location/team/${encodeURIComponent(teamId)}`}
                />
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
