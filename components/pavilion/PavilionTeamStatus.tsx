"use client";

import { useState } from "react";
import Link from "next/link";
import { ALL_LOCATIONS, type LocationCode, type TeamStatusResult } from "@/lib/teams/getTeamStatus";
import { LocationStatusGrid, LOCATION_NAMES } from "./LocationStatusGrid";
import { toIST } from "@/lib/utils/time";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, ArrowRight, Trophy, AlertTriangle, Users, X, FileText, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PavilionTeamStatusProps {
  statusResult: TeamStatusResult;
  onReleaseStage?: () => void;
  onRecordFinish?: () => void;
  onIssueReplacement?: () => void;
  onLogDiscrepancy?: () => void;
}

export function PavilionTeamStatus({
  statusResult,
  onReleaseStage,
  onRecordFinish,
  onIssueReplacement,
  onLogDiscrepancy,
}: PavilionTeamStatusProps) {
  const [showDiscrepancyModal, setShowDiscrepancyModal] = useState(false);
  const [discrepancyStation, setDiscrepancyStation] = useState<LocationCode>("A1");
  const [discrepancyType, setDiscrepancyType] = useState<
    "DB_COMPLETE_STICKER_MISSING" | "STICKER_PRESENT_DB_INCOMPLETE"
  >("DB_COMPLETE_STICKER_MISSING");
  const [discrepancyNotes, setDiscrepancyNotes] = useState("");
  const [discrepancySubmitting, setDiscrepancySubmitting] = useState(false);
  const [discrepancySuccess, setDiscrepancySuccess] = useState<string | null>(null);
  const [discrepancyError, setDiscrepancyError] = useState<string | null>(null);

  const { team, locations, location_details, pending_remedials, stage_state } =
    statusResult;

  const canReleaseNextStage =
    team.current_stage < 3 &&
    stage_state.is_stage_complete &&
    !team.finished_at;

  const canRecordFinalFinish =
    team.current_stage === 3 &&
    stage_state.is_stage_complete &&
    !team.finished_at;

  const isFinished = !!team.finished_at;

  function getRouteBadgeVariant(route?: string) {
    switch (route) {
      case "WHITE":
        return "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200";
      case "MILK":
        return "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300";
      case "DARK":
        return "bg-slate-900 text-white border-slate-700 dark:bg-slate-950 dark:text-slate-100";
      default:
        return "bg-muted text-foreground border-border";
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Header & Identity */}
      <Card className="shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-3xl font-bold text-primary bg-primary/10 px-3.5 py-1 rounded-xl border border-primary/20">
                {team.team_id}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Route:
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold border ${getRouteBadgeVariant(team.route)}`}>
                    {team.route}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Current State:{" "}
                  <span className="font-bold text-foreground">
                    {isFinished ? "FINISHED" : `Stage ${team.current_stage}`}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/pavilion"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                ← Back to Team Lookup
              </Link>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Finished Banner */}
          {isFinished && (
            <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-950 dark:text-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Trophy className="h-5 w-5 text-purple-600 dark:text-purple-400 shrink-0" aria-hidden="true" />
                <span>Official Event Finish Recorded</span>
              </div>
              <span className="font-mono text-xs font-semibold bg-background px-2.5 py-1 rounded border border-purple-500/30 tabular-nums">
                {toIST(team.finished_at!)} IST
              </span>
            </div>
          )}

          {/* 2. Participant Verification */}
          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                Registered Participants (Verify Physical Presence)
              </h3>
              <Badge variant="outline" className="text-2xs text-amber-800 dark:text-amber-300 border-amber-300">
                <Users className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                Must be exactly 3 members
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {team.participants.map((p, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-muted/40 border border-border"
                >
                  <p className="text-xs font-semibold text-foreground">{p.name}</p>
                  <p className="text-2xs font-mono text-muted-foreground mt-0.5">
                    {p.roll || "No roll number"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Pending Remedial Warning Banners */}
      {pending_remedials.length > 0 && (
        <div className="space-y-3">
          {pending_remedials.map((r, i) => (
            <Alert key={r.id || i} variant="warning">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle className="text-xs font-bold uppercase tracking-wider">
                PENDING REMEDIAL TASK REQUIRED
              </AlertTitle>
              <AlertDescription className="text-xs mt-1 leading-relaxed">
                Team exhausted attempts at{" "}
                <strong className="underline">
                  {r.failed_location} ({LOCATION_NAMES[r.failed_location as keyof typeof LOCATION_NAMES] || r.failed_location})
                </strong>
                . They must complete remedial at{" "}
                <strong className="underline">
                  {r.remedial_location} ({LOCATION_NAMES[r.remedial_location as keyof typeof LOCATION_NAMES] || r.remedial_location})
                </strong>
                .
              </AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {/* 4. Location Status Grid */}
      <LocationStatusGrid
        locations={locations}
        locationDetails={location_details}
        pendingRemedials={pending_remedials}
        route={team.route}
      />

      {/* 5. Pavilion Operational Actions */}
      <Card className="shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pavilion Actions
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Primary State Transition Action */}
          {canReleaseNextStage && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  Stage {team.current_stage} Complete!
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Both required stations have verified digital completions.
                </p>
              </div>
              {onReleaseStage ? (
                <Button
                  type="button"
                  variant="success"
                  onClick={onReleaseStage}
                  className="font-bold text-xs uppercase tracking-wider shrink-0"
                >
                  RELEASE STAGE {team.current_stage + 1}
                </Button>
              ) : (
                <Link
                  href={`/pavilion/team/${encodeURIComponent(team.team_id)}/release/${team.current_stage}`}
                  className={cn(buttonVariants({ variant: "success" }), "font-bold text-xs uppercase tracking-wider shrink-0")}
                >
                  RELEASE STAGE {team.current_stage + 1}
                </Link>
              )}
            </div>
          )}

          {canRecordFinalFinish && (
            <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-purple-950 dark:text-purple-200">
                  Stage 3 Verified Complete!
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Team has successfully cleared all 3 stages.
                </p>
              </div>
              {onRecordFinish ? (
                <Button
                  type="button"
                  onClick={onRecordFinish}
                  className="font-bold text-xs uppercase tracking-wider shrink-0 bg-purple-600 hover:bg-purple-700 text-white"
                >
                  RECORD FINAL FINISH
                </Button>
              ) : (
                <Link
                  href={`/pavilion/team/${encodeURIComponent(team.team_id)}/final-completion`}
                  className={cn(buttonVariants({ variant: "default" }), "font-bold text-xs uppercase tracking-wider shrink-0 bg-purple-600 hover:bg-purple-700 text-white")}
                >
                  RECORD FINAL FINISH
                </Link>
              )}
            </div>
          )}

          {!canReleaseNextStage && !canRecordFinalFinish && !isFinished && (
            <div className="p-3.5 rounded-lg bg-muted/50 border border-border text-xs text-muted-foreground">
              Stage {team.current_stage} in progress. Both stations for this
              stage must have NORMAL completions recorded before the next stage
              can be released.
            </div>
          )}

          {/* Secondary Actions */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            {onIssueReplacement ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onIssueReplacement}
                className="text-xs"
              >
                Issue Replacement Card
              </Button>
            ) : (
              <Link
                href={`/pavilion/team/${encodeURIComponent(team.team_id)}/card-replacement`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs")}
              >
                Issue Replacement Card
              </Link>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onLogDiscrepancy || (() => setShowDiscrepancyModal(true))}
              className="text-xs"
            >
              Log Card Discrepancy
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Discrepancy Modal Dialog */}
      {showDiscrepancyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discrepancy-modal-title"
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-card rounded-xl shadow-lg max-w-md w-full p-6 space-y-4 border border-border">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 id="discrepancy-modal-title" className="font-bold text-foreground text-sm">
                Log Card / DB Discrepancy — Team {team.team_id}
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => {
                  setShowDiscrepancyModal(false);
                  setDiscrepancyError(null);
                  setDiscrepancySuccess(null);
                }}
                className="text-muted-foreground hover:text-foreground p-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {discrepancySuccess ? (
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-xs font-semibold">{discrepancySuccess}</AlertDescription>
              </Alert>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setDiscrepancySubmitting(true);
                  setDiscrepancyError(null);
                  try {
                    const res = await fetch("/api/pavilion/discrepancy", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        team_id: team.team_id,
                        location_code: discrepancyStation,
                        discrepancy_type: discrepancyType,
                        notes: discrepancyNotes.trim() || undefined,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || "Failed to log discrepancy");
                    setDiscrepancySuccess(`Discrepancy logged at ${data.logged_at_ist || "now"}. Anomaly flag raised.`);
                    setTimeout(() => {
                      setShowDiscrepancyModal(false);
                      setDiscrepancySuccess(null);
                    }, 2000);
                  } catch (err: any) {
                    setDiscrepancyError(err.message || "Failed to log discrepancy");
                  } finally {
                    setDiscrepancySubmitting(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    Station Location
                  </label>
                  <select
                    value={discrepancyStation}
                    onChange={(e) => setDiscrepancyStation(e.target.value as LocationCode)}
                    className="w-full px-3 py-2 border border-input rounded-lg text-xs font-medium bg-background text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {ALL_LOCATIONS.map((code) => (
                      <option key={code} value={code}>
                        {code} — {LOCATION_NAMES[code] || code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    Discrepancy Type
                  </label>
                  <select
                    value={discrepancyType}
                    onChange={(e) => setDiscrepancyType(e.target.value as any)}
                    className="w-full px-3 py-2 border border-input rounded-lg text-xs font-medium bg-background text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="DB_COMPLETE_STICKER_MISSING">
                      Database Complete, Physical Sticker Missing
                    </option>
                    <option value="STICKER_PRESENT_DB_INCOMPLETE">
                      Physical Sticker Present, Database Incomplete
                    </option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-foreground">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={discrepancyNotes}
                    onChange={(e) => setDiscrepancyNotes(e.target.value)}
                    placeholder="Details about physical card condition, student statement, etc.…"
                    className="w-full px-3 py-2 border border-input rounded-lg text-xs bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground"
                  />
                </div>

                {discrepancyError && (
                  <Alert variant="destructive">
                    <AlertDescription className="text-xs font-medium">{discrepancyError}</AlertDescription>
                  </Alert>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowDiscrepancyModal(false)}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={discrepancySubmitting}
                    className="text-xs"
                  >
                    {discrepancySubmitting ? "Logging…" : "Submit Discrepancy"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
