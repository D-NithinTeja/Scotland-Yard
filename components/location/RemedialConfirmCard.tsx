"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, AlertCircle, Loader2 } from "lucide-react";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { RemedialAssignmentResult } from "@/lib/remedial/assignRemedial";
import { UndoActionButton } from "./UndoActionButton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export interface RemedialConfirmCardProps {
  teamId: string;
  teamName?: string | null;
  stationCode: LocationCode;
  stationName: string;
  initialAssignment?: RemedialAssignmentResult;
  onDone?: () => void;
}

export function RemedialConfirmCard({
  teamId,
  teamName,
  stationCode,
  stationName,
  initialAssignment,
  onDone,
}: RemedialConfirmCardProps) {
  const router = useRouter();

  const [assignment, setAssignment] = useState<RemedialAssignmentResult | null>(
    initialAssignment || null
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialAssignment);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const hasSubmittedRef = useRef(false);

  const fetchAssignment = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/location/remedial-assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: teamId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to assign remedial location.");
      }

      setAssignment(data);
    } catch (err: any) {
      setError(
        err instanceof Error
          ? err.message
          : "Error assigning remedial location. Please retry."
      );
    } finally {
      setIsLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    if (initialAssignment) {
      setAssignment(initialAssignment);
      setIsLoading(false);
      return;
    }

    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    fetchAssignment();
  }, [initialAssignment, fetchAssignment]);

  const handleRetry = () => {
    hasSubmittedRef.current = false;
    fetchAssignment();
  };

  const handleDone = () => {
    setIsFinishing(true);
    if (onDone) {
      onDone();
    } else {
      router.push("/location");
    }
  };

  return (
    <Card
      data-testid="remedial-confirm-card"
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
              Current Station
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
            <Loader2 className="h-8 w-8 animate-spin text-amber-600 mx-auto motion-reduce:animate-none" />
            <p className="text-sm font-semibold text-foreground">
              Assigning remedial task on server...
            </p>
            <p className="text-xs text-muted-foreground">
              Determining assigned location from official route mapping.
            </p>
          </div>
        )}

        {/* 3. Error State */}
        {!isLoading && error && (
          <Alert variant="destructive" data-testid="error-state" className="space-y-2">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Error assigning remedial task</h2>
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
                Retry Remedial Assignment
              </Button>
            </div>
          </Alert>
        )}

        {/* 4. Success State */}
        {!isLoading && assignment && (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <div
                aria-hidden="true"
                className="w-12 h-12 bg-amber-500/15 text-amber-600 rounded-full flex items-center justify-center mx-auto"
              >
                <AlertTriangle className="h-7 w-7" />
              </div>

              <h1
                data-testid="remedial-heading"
                className="text-xl font-bold text-amber-900 dark:text-amber-300 tracking-tight"
              >
                ATTEMPTS EXHAUSTED — REMEDIAL TASK: {assignment.remedial_location_name} ({assignment.remedial_location})
              </h1>

              <p
                data-testid="original-station-status"
                className="text-xs sm:text-sm font-medium text-foreground bg-muted/50 py-2 px-3 rounded-lg border border-border inline-block"
              >
                {stationCode} ({stationName}) remains incomplete.
              </p>
            </div>

            {/* Remedial Destination Card */}
            <div className="p-4 bg-primary/10 border border-primary/20 rounded-xl text-center space-y-1.5 text-primary">
              <span className="text-2xs font-bold uppercase tracking-wider block text-primary/80">
                Instructions for Volunteer
              </span>
              <p
                data-testid="remedial-instruction"
                className="text-base font-bold text-foreground"
              >
                Direct team to {assignment.remedial_location_name} ({assignment.remedial_location}).
              </p>
              <p className="text-2xs text-muted-foreground">
                Team must visit this remedial station to clear their challenge before returning.
              </p>
              {assignment.assigned_at_ist && (
                <p
                  data-testid="assigned-time"
                  className="text-2xs font-mono text-muted-foreground pt-1 border-t border-primary/10"
                >
                  Assigned at: {assignment.assigned_at_ist}
                </p>
              )}
            </div>

            {/* Done Action & Undo */}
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
