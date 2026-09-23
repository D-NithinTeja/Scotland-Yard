"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { StickerPrompt } from "./StickerPrompt";
import { UndoActionButton } from "./UndoActionButton";
import { toISTTime } from "@/lib/utils/time";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export interface PassConfirmCardProps {
  teamId: string;
  teamName?: string | null;
  stationCode: LocationCode;
  stationName: string;
  completionType?: "NORMAL" | "REMEDIAL";
  completion_confirmed?: boolean;
  initialCompletedAt?: string;
  onDone?: () => void;
}

export function PassConfirmCard({
  teamId,
  teamName,
  stationCode,
  stationName,
  completionType = "NORMAL",
  completion_confirmed = false,
  initialCompletedAt,
  onDone,
}: PassConfirmCardProps) {
  const router = useRouter();

  const [isConfirmed, setIsConfirmed] = useState<boolean>(completion_confirmed);
  const [completedAtUtc, setCompletedAtUtc] = useState<string | null>(
    initialCompletedAt || null
  );
  const [completedAtIst, setCompletedAtIst] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(!completion_confirmed);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const hasSubmittedRef = useRef(false);

  const executeCompletion = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/location/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          completion_type: completionType,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error recording completion — contact admin");
      }

      setCompletedAtUtc(data.completed_at_utc || new Date().toISOString());
      setCompletedAtIst(data.completed_at_ist || null);
      setIsConfirmed(true);
    } catch (err: any) {
      setError(
        err instanceof Error
          ? err.message
          : "Error recording completion — contact admin"
      );
      setIsConfirmed(false);
    } finally {
      setIsLoading(false);
    }
  }, [teamId, completionType]);

  useEffect(() => {
    if (completion_confirmed) {
      setIsConfirmed(true);
      setIsLoading(false);
      return;
    }

    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    executeCompletion();
  }, [completion_confirmed, executeCompletion]);

  const handleRetry = () => {
    hasSubmittedRef.current = false;
    executeCompletion();
  };

  const handleDone = () => {
    setIsFinishing(true);
    if (onDone) {
      onDone();
    } else {
      router.push("/location");
    }
  };

  const getFormattedTime = (): string => {
    if (completedAtUtc) {
      return `${toISTTime(completedAtUtc)} IST`;
    }
    if (completedAtIst) {
      const parts = completedAtIst.split(", ");
      const timePart = parts.length > 1 ? parts[1] : parts[0];
      return `${timePart.replace(/ IST$/, "")} IST`;
    }
    return "";
  };

  return (
    <Card
      data-testid="pass-confirm-card"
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
              Station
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
            <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto motion-reduce:animate-none" />
            <p className="text-sm font-semibold text-foreground">
              Recording completion on server...
            </p>
            <p className="text-xs text-muted-foreground">
              Please wait while the server confirms database write.
            </p>
          </div>
        )}

        {/* 3. Error State */}
        {!isLoading && error && (
          <div
            data-testid="error-state"
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-destructive/30 bg-destructive/10 p-5 text-center space-y-3"
          >
            <AlertCircle className="h-8 w-8 text-destructive mx-auto" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-destructive">
                Error recording completion — contact admin
              </h2>
              <p className="text-xs text-muted-foreground mt-1">{error}</p>
            </div>
            <p className="text-2xs font-semibold text-destructive uppercase tracking-wider">
              DO NOT issue a sticker until completion is confirmed by server.
            </p>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              data-testid="retry-button"
              onClick={handleRetry}
            >
              Retry Recording Completion
            </Button>
          </div>
        )}

        {/* 4. Confirmed State */}
        {!isLoading && isConfirmed && (
          <div className="space-y-6">
            {/* Green Checkmark & Heading */}
            <div className="text-center space-y-2">
              <div
                aria-hidden="true"
                className="w-12 h-12 bg-emerald-500/15 text-emerald-600 rounded-full flex items-center justify-center mx-auto"
              >
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1
                data-testid="pass-confirmed-heading"
                className="text-2xl font-bold text-emerald-600 tracking-tight"
              >
                PASS CONFIRMED
              </h1>
              <p
                data-testid="official-time"
                className="text-sm font-mono font-semibold text-foreground tabular-nums"
              >
                Official time: {getFormattedTime()}
              </p>
              <p className="text-xs text-muted-foreground">
                Database record saved.
              </p>
            </div>

            {/* Sticker Prompt */}
            <StickerPrompt
              stationCode={stationCode}
              stationName={stationName}
            />

            {/* Action buttons */}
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
                  actionToUndo="PASS"
                  stationCode={stationCode}
                  label="Accidental click? Undo this PASS"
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
