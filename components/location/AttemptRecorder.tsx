"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface AttemptRecorderProps {
  teamId: string;
  teamName?: string | null;
  station: LocationCode;
  stationName: string;
  currentStage: number;
  initialAttemptNumber: number;
  isRemedial?: boolean;
  onNavigate?: (url: string) => void;
}

export function AttemptRecorder({
  teamId,
  teamName,
  station,
  stationName,
  currentStage,
  initialAttemptNumber,
  isRemedial = false,
  onNavigate,
}: AttemptRecorderProps) {
  const router = useRouter();

  const [currentAttempt, setCurrentAttempt] = useState(
    Math.min(3, Math.max(1, initialAttemptNumber))
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingResult, setSubmittingResult] = useState<"PASS" | "FAIL" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const [isGameOver, setIsGameOver] = useState(false);

  const navigate = (url: string) => {
    if (onNavigate) {
      onNavigate(url);
    } else {
      router.push(url);
    }
  };

  async function handleRecordAttempt(result: "PASS" | "FAIL") {
    if (isSubmitting || isGameOver) return;

    setIsSubmitting(true);
    setSubmittingResult(result);
    setError(null);
    setLastMessage(null);

    try {
      const response = await fetch("/api/location/game-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          result,
          single_action_fail: result === "FAIL",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to record game attempt.");
      }

      // Handle PASS: Navigate immediately to pass confirmation screen
      if (result === "PASS") {
        setIsGameOver(true);
        const passUrl = `/location/team/${encodeURIComponent(teamId)}/pass-confirm${
          isRemedial ? "?type=REMEDIAL" : "?type=NORMAL"
        }`;
        navigate(passUrl);
        return;
      }

      // Handle FAIL: Single-action fail transitions immediately
      if (result === "FAIL") {
        const remaining = data.attempts_remaining ?? 0;

        if (remaining > 0) {
          setLastMessage(`FAIL RECORDED — ${remaining} attempt${remaining === 1 ? "" : "s"} remaining`);
          setCurrentAttempt(data.attempt_number + 1);
          setIsSubmitting(false);
          setSubmittingResult(null);
        } else {
          // All attempts exhausted!
          setIsGameOver(true);

          if (isRemedial) {
            navigate(`/location/team/${encodeURIComponent(teamId)}/remedial-fail`);
          } else if (currentStage === 1) {
            navigate(`/location/team/${encodeURIComponent(teamId)}/stage1-fail`);
          } else {
            navigate(`/location/team/${encodeURIComponent(teamId)}/remedial-assign`);
          }
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network request failed. Please tap again to retry."
      );
      setIsSubmitting(false);
      setSubmittingResult(null);
    }
  }

  return (
    <Card className="shadow-xs">
      <CardHeader className="pb-4 border-b border-border">
        {/* 1. Header & Context */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
              Game Station · Decision Recorder
            </span>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <div>
                <h1
                  data-testid="game-team-id"
                  className="font-mono text-3xl font-bold tracking-tight text-foreground"
                >
                  {teamId}
                </h1>
                {teamName && (
                  <p className="text-sm font-medium text-muted-foreground mt-0.5">
                    {teamName}
                  </p>
                )}
              </div>
              <Badge variant="secondary" className="font-mono text-xs">
                Stage {currentStage}
              </Badge>
              {isRemedial && (
                <Badge variant="warning" className="font-mono text-xs">
                  Remedial Visit
                </Badge>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-sm font-semibold text-foreground block">
              {station} — {stationName}
            </span>
            <span className="text-2xs text-muted-foreground">Single-Action Assessment</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-6">
        {/* Screen-reader and backward-compatibility indicator */}
        <span className="sr-only" data-testid="attempt-indicator">
          Attempt {currentAttempt} of 3
        </span>

        {/* 2. Feedback / Status Messages */}
        {lastMessage && (
          <Alert variant="warning" data-testid="attempt-feedback-banner">
            <AlertDescription className="text-center font-bold text-xs">
              {lastMessage}
            </AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive" data-testid="attempt-error-banner">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="text-xs space-y-1">
              <p className="font-bold">Error recording attempt:</p>
              <p>{error}</p>
              <p className="text-2xs opacity-80 mt-1">Tap PASS or FAIL again to retry.</p>
            </AlertDescription>
          </Alert>
        )}

        {/* 3. Decision Prompt */}
        <div className="text-center py-2">
          <p className="text-sm font-medium text-muted-foreground">
            Evaluate team performance and record decision:
          </p>
        </div>

        {/* 4. Large Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          {/* PASS Button */}
          <button
            type="button"
            data-testid="pass-button"
            disabled={isSubmitting || isGameOver}
            onClick={() => handleRecordAttempt("PASS")}
            className={cn(
              "py-5 px-6 rounded-xl font-bold text-lg tracking-wide transition-colors flex flex-col items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 motion-reduce:transition-none cursor-pointer",
              isSubmitting || isGameOver
                ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                : "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-xs"
            )}
          >
            {isSubmitting && submittingResult === "PASS" ? (
              <span className="flex items-center gap-2 text-xl font-bold">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Recording PASS…</span>
              </span>
            ) : (
              <>
                <span className="text-2xl font-black leading-none flex items-center gap-1.5">
                  <span>✓ PASS</span>
                </span>
                <span className="text-2xs font-normal opacity-90">
                  Team passed challenge — Proceed to completion
                </span>
              </>
            )}
          </button>

          {/* FAIL Button */}
          <button
            type="button"
            data-testid="fail-button"
            disabled={isSubmitting || isGameOver}
            onClick={() => handleRecordAttempt("FAIL")}
            className={cn(
              "py-5 px-6 rounded-xl font-bold text-lg tracking-wide transition-colors flex flex-col items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 motion-reduce:transition-none cursor-pointer",
              isSubmitting || isGameOver
                ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                : "bg-destructive hover:bg-destructive/90 active:bg-destructive/95 text-destructive-foreground shadow-xs"
            )}
          >
            {isSubmitting && submittingResult === "FAIL" ? (
              <span className="flex items-center gap-2 text-xl font-bold">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Recording FAIL…</span>
              </span>
            ) : (
              <>
                <span className="text-2xl font-black leading-none flex items-center gap-1.5">
                  <span>✗ FAIL</span>
                </span>
                <span className="text-2xs font-normal opacity-90">
                  Challenge failed — Route to remedial or re-queue
                </span>
              </>
            )}
          </button>
        </div>

        {/* 5. In-flight loading status */}
        {isSubmitting && (
          <div
            data-testid="attempt-loading"
            role="status"
            aria-live="polite"
            className="text-center text-xs font-medium text-muted-foreground flex items-center justify-center gap-2 py-2"
          >
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span>Recording result on server...</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
