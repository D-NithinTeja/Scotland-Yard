"use client";

import { useState, useRef, useEffect } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ArrowRight,
  RotateCcw,
  Users,
  MapPin,
  Clock,
  ArrowLeftRight,
  Undo2,
  Check,
} from "lucide-react";
import { TEAM_ID_REGEX } from "./TeamIdInput";
import { OperatorRulesDrawer } from "./OperatorRulesDrawer";
import { StationSwitcherModal } from "./StationSwitcherModal";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { EligibilityResult } from "@/lib/eligibility/checkEligibility";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface LocationOperatorStationProps {
  stationCode: LocationCode | null;
  stationName: string | null;
  initialTeamId?: string;
  initialEligibility?: EligibilityResult | null;
}

export function LocationOperatorStation({
  stationCode,
  stationName,
  initialTeamId = "",
  initialEligibility = null,
}: LocationOperatorStationProps) {
  // Station State
  const [activeStation, setActiveStation] = useState<LocationCode | null>(
    stationCode ? (stationCode.trim().toUpperCase() as LocationCode) : null
  );
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Master lookup state
  const [teamIdInput, setTeamIdInput] = useState(initialTeamId);
  const [inputError, setInputError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(initialEligibility);

  // Decision & recording state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingResult, setSubmittingResult] = useState<"PASS" | "FAIL" | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [recordedState, setRecordedState] = useState<{
    result: "PASS" | "FAIL";
    timestamp: string;
    details?: string;
  } | null>(null);

  // Undo misclick state
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoMessage, setUndoMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Derive authoritative station code and full campus location name (never show C2 — C2)
  const currentStationCode = (activeStation ? activeStation.trim().toUpperCase() : "B1") as LocationCode;
  const resolvedStationName =
    LOCATION_NAMES[currentStationCode] || stationName || "Game Station";

  // Autofocus input when on initial state
  useEffect(() => {
    if (!eligibility && inputRef.current) {
      inputRef.current.focus();
    }
  }, [eligibility]);

  const displayStageNumber = eligibility?.team?.current_stage ?? 1;

  // Handle Team ID lookup
  async function handleCheckTeam(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (isChecking) return;

    const cleanId = teamIdInput.trim().toUpperCase();

    if (!cleanId) {
      setInputError("Please enter a Team ID.");
      return;
    }

    if (!TEAM_ID_REGEX.test(cleanId)) {
      setInputError("Invalid format. Enter W, M, or D + 3 digits (e.g. W001).");
      return;
    }

    setInputError(null);
    setIsChecking(true);
    setSubmissionError(null);
    setRecordedState(null);
    setUndoMessage(null);

    try {
      const res = await fetch("/api/location/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: cleanId, location_code: currentStationCode }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to check team eligibility.");
      }

      setEligibility(data);
    } catch (err) {
      setInputError(
        err instanceof Error
          ? err.message
          : "Network error occurred while checking team."
      );
    } finally {
      setIsChecking(false);
    }
  }

  // Handle Recording PASS or FAIL decision
  async function handleRecordDecision(decision: "PASS" | "FAIL") {
    if (isSubmitting || isUndoing || recordedState || !eligibility?.team) return;

    setIsSubmitting(true);
    setSubmittingResult(decision);
    setSubmissionError(null);
    setUndoMessage(null);

    const teamId = eligibility.team.team_id;
    const isRemedialVisit = eligibility.status === "AUTHORIZED_AS_REMEDIAL";

    try {
      // 1. Concurrently trigger attempt recording (and completion if PASS)
      const attemptPromise = fetch("/api/location/game-attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          result: decision,
          single_action_fail: decision === "FAIL",
          location_code: currentStationCode,
        }),
      });

      const completePromise =
        decision === "PASS"
          ? fetch("/api/location/complete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              team_id: teamId,
              completion_type: isRemedialVisit ? "REMEDIAL" : "NORMAL",
              location_code: currentStationCode,
            }),
          })
          : null;

      let attemptData: any = null;
      let recordedTime = "";

      if (decision === "PASS" && completePromise) {
        const [attemptRes, completeRes] = await Promise.all([
          attemptPromise,
          completePromise,
        ]);

        attemptData = await attemptRes.json();
        const completeData = await completeRes.json();

        if (!attemptRes.ok) {
          throw new Error(attemptData.error || "Failed to record game attempt.");
        }
        if (!completeRes.ok) {
          throw new Error(completeData.error || "Failed to record location completion.");
        }

        recordedTime =
          completeData?.data?.completed_at_ist ||
          attemptData?.created_at_ist ||
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          }) + " IST";
      } else {
        const attemptRes = await attemptPromise;
        attemptData = await attemptRes.json();

        if (!attemptRes.ok) {
          throw new Error(attemptData.error || "Failed to record game attempt.");
        }

        recordedTime =
          attemptData?.created_at_ist ||
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          }) + " IST";
      }

      setRecordedState({
        result: decision,
        timestamp: recordedTime,
        details:
          decision === "PASS"
            ? "Station challenge completed successfully."
            : isRemedialVisit
              ? "Remedial challenge failed. Direct team back to Pavilion."
              : eligibility.team.current_stage === 1
                ? "Stage 1 challenge failed. Direct team back to Pavilion queue."
                : "Challenge failed. Remedial task will be assigned.",
      });
    } catch (err) {
      setSubmissionError(
        err instanceof Error
          ? err.message
          : "Submission failed. Tap again to retry."
      );
    } finally {
      setIsSubmitting(false);
      setSubmittingResult(null);
    }
  }

  // Handle Undo Misclick Action
  async function handleUndoMisclick() {
    if (!recordedState || !eligibility?.team || isUndoing) return;

    setIsUndoing(true);
    setSubmissionError(null);

    const teamId = eligibility.team.team_id;
    const actionToUndo = recordedState.result;

    try {
      const res = await fetch("/api/location/undo-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          action_to_undo: actionToUndo,
          station: currentStationCode,
          reason: "Operator misclick correction",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to undo action.");
      }

      // Restore pre-decision state so operator can re-record
      setRecordedState(null);
      setUndoMessage(`Action ${actionToUndo} was undone. You can record the correct result now.`);
    } catch (err) {
      setSubmissionError(
        err instanceof Error
          ? err.message
          : "Failed to revert action. Please check network or try again."
      );
    } finally {
      setIsUndoing(false);
    }
  }

  // Reset station to initial state
  function handleResetStation() {
    setEligibility(null);
    setTeamIdInput("");
    setInputError(null);
    setSubmissionError(null);
    setRecordedState(null);
    setUndoMessage(null);
    setIsSubmitting(false);
    setSubmittingResult(null);
  }

  // Route badge helper
  function getRouteBadgeClass(route?: string) {
    switch (route) {
      case "WHITE":
        return "bg-slate-100 text-slate-900 border-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700";
      case "MILK":
        return "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800";
      case "DARK":
        return "bg-slate-900 text-slate-100 border-slate-700 dark:bg-slate-950 dark:text-slate-100";
      default:
        return "bg-muted text-foreground border-border";
    }
  }

  const team = eligibility?.team;
  const isAuthorized = eligibility?.authorized ?? false;
  const isRemedial = eligibility?.status === "AUTHORIZED_AS_REMEDIAL";

  return (
    <div className="w-full flex-1 flex flex-col justify-between max-w-md mx-auto px-4 py-4 sm:py-6">
      <div className="space-y-4">
        {/* =========================================================================
            1. LOCATION HEADER + STATION SWITCHER TRIGGER
           ========================================================================= */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-border/60">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
              <MapPin className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>Current Location</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mt-0.5 truncate">
              {currentStationCode} — {resolvedStationName}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setIsSwitcherOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Switch</span>
          </button>
        </div>

        {/* Undo confirmation notice */}
        {undoMessage && (
          <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 py-2">
            <CheckCircle2 className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <AlertDescription className="text-xs font-semibold">
              {undoMessage}
            </AlertDescription>
          </Alert>
        )}

        {/* =========================================================================
            2. INITIAL STATE: Team ID input & Check Team button only
           ========================================================================= */}
        {!eligibility && (
          <div className="space-y-4 pt-2 animate-in fade-in-50 duration-200">
            <form onSubmit={handleCheckTeam} className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="team-id"
                  className="text-xs font-semibold text-foreground uppercase tracking-wide flex items-center justify-between"
                >
                  <span>Enter Team ID</span>
                  <span className="text-2xs font-mono text-muted-foreground lowercase">
                    [W/M/D + 3 digits]
                  </span>
                </label>

                <div className="relative">
                  <input
                    ref={inputRef}
                    id="team-id"
                    name="team_id"
                    type="text"
                    data-testid="team-id-input"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={isChecking}
                    value={teamIdInput}
                    onChange={(e) => {
                      setTeamIdInput(e.target.value.toUpperCase());
                      if (inputError) setInputError(null);
                    }}
                    placeholder="e.g. W001, M012, D003"
                    className="w-full text-center sm:text-left font-mono text-2xl sm:text-3xl font-bold uppercase tracking-widest px-4 py-3.5 rounded-xl border-2 border-input bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:border-primary transition-all text-foreground shadow-2xs placeholder:text-muted-foreground/40 placeholder:text-base placeholder:tracking-normal placeholder:font-sans h-16"
                  />
                </div>

                {inputError && (
                  <Alert variant="destructive" data-testid="team-id-error">
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    <AlertDescription className="text-xs font-medium">
                      {inputError}
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Check Team Primary Touch Target */}
              <Button
                type="submit"
                data-testid="check-team-button"
                disabled={isChecking}
                className="w-full h-14 text-base font-bold tracking-wide rounded-xl cursor-pointer shadow-xs transition-transform active:scale-[0.99]"
              >
                {isChecking ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin mr-2" aria-hidden="true" />
                    <span>CHECKING TEAM…</span>
                  </>
                ) : (
                  <>
                    <span>CHECK TEAM</span>
                    <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          </div>
        )}

        {/* =========================================================================
            3. LOOKUP SUCCEEDED STATE: Team details, Status, Pass/Fail controls
           ========================================================================= */}
        {eligibility && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            {/* Team Identity Banner */}
            <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
                    Verified Team ID
                  </span>
                  <h2
                    data-testid="team-id-heading"
                    className="font-mono text-3xl font-extrabold tracking-tight text-foreground leading-none mt-1"
                  >
                    {team ? team.team_id : teamIdInput}
                  </h2>
                  {team?.team_name && (
                    <p className="text-xs font-medium text-muted-foreground mt-1">
                      {team.team_name}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {team?.route && (
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Route
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border ${getRouteBadgeClass(
                          team.route
                        )}`}
                      >
                        {team.route}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleResetStation}
                    disabled={isSubmitting || isUndoing}
                    title="Change team / Go back"
                    aria-label="Change team"
                    className="h-8 px-2.5 rounded-lg border border-border bg-muted/60 hover:bg-muted hover:text-foreground text-xs font-semibold text-muted-foreground inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Change</span>
                  </button>
                </div>
              </div>

              {/* 3-Member Participant List */}
              {team?.participants && team.participants.length > 0 && (
                <div className="pt-3 border-t border-border/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-2xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <Users className="h-3 w-3 text-primary" aria-hidden="true" />
                      3 Registered Members
                    </span>
                    <span className="text-2xs text-muted-foreground font-medium">
                      Verify presence
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {team.participants.map((p, idx) => (
                      <div
                        key={idx}
                        data-testid={`participant-card-${idx}`}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40 border border-border/60 text-xs"
                      >
                        <span className="font-semibold text-foreground truncate mr-2">
                          {p.name}
                        </span>
                        {p.roll ? (
                          <span className="font-mono text-2xs text-muted-foreground shrink-0">
                            {p.roll}
                          </span>
                        ) : (
                          <span className="text-2xs text-muted-foreground/60 italic shrink-0">
                            Member {idx + 1}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Authorization Status Display */}
            {isAuthorized ? (
              /* AUTHORIZED STATE */
              <div
                data-testid="authorized-container"
                className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-base font-bold tracking-tight uppercase text-emerald-800 dark:text-emerald-300">
                    {isRemedial ? "Authorized — Remedial Visit" : "Authorized"}
                  </span>
                </div>
                <p
                  data-testid="operator-message"
                  className="text-xs font-medium opacity-90 pl-7"
                >
                  {eligibility.operator_message || "Team is authorized to play at this station."}
                </p>
              </div>
            ) : (
              /* NOT AUTHORIZED STATE */
              <div
                data-testid="not-authorized-container"
                className="p-5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive space-y-2 text-center"
              >
                <XCircle className="h-8 w-8 text-destructive mx-auto" aria-hidden="true" />
                <div>
                  <span
                    data-testid="participant-message"
                    className="text-xl font-bold tracking-tight uppercase block"
                  >
                    Not Authorized
                  </span>
                  {eligibility.operator_message && (
                    <p
                      data-testid="operator-message"
                      className="text-xs font-semibold text-foreground/90 mt-1"
                    >
                      {eligibility.operator_message}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Error banner during decision submission */}
            {submissionError && (
              <Alert variant="destructive" data-testid="attempt-error-banner">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-xs font-medium">
                  {submissionError}
                </AlertDescription>
              </Alert>
            )}

            {/* =====================================================================
                RESULT ACTIONS: Pass & Fail (Mutually exclusive, single-use)
               ===================================================================== */}
            {isAuthorized && !recordedState && (
              <div className="pt-1 space-y-3">
                <div className="text-center">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Record Station Result
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* PASS Button */}
                  <button
                    type="button"
                    data-testid="pass-button"
                    disabled={isSubmitting || isUndoing}
                    onClick={() => handleRecordDecision("PASS")}
                    className={cn(
                      "h-16 px-4 rounded-xl font-extrabold text-lg tracking-wide transition-transform flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
                      isSubmitting || isUndoing
                        ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                        : "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-xs active:scale-[0.98]"
                    )}
                  >
                    {isSubmitting && submittingResult === "PASS" ? (
                      <span className="flex items-center gap-2 text-sm font-bold">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Recording…</span>
                      </span>
                    ) : (
                      <>
                        <span className="text-xl leading-none font-black">✓ PASS</span>
                      </>
                    )}
                  </button>

                  {/* FAIL Button */}
                  <button
                    type="button"
                    data-testid="fail-button"
                    disabled={isSubmitting || isUndoing}
                    onClick={() => handleRecordDecision("FAIL")}
                    className={cn(
                      "h-16 px-4 rounded-xl font-extrabold text-lg tracking-wide transition-transform flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive",
                      isSubmitting || isUndoing
                        ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                        : "bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white shadow-xs active:scale-[0.98]"
                    )}
                  >
                    {isSubmitting && submittingResult === "FAIL" ? (
                      <span className="flex items-center gap-2 text-sm font-bold">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Recording…</span>
                      </span>
                    ) : (
                      <>
                        <span className="text-xl leading-none font-black">✗ FAIL</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Cancel & Go Back option */}
                <div className="pt-2 flex justify-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSubmitting || isUndoing}
                    onClick={handleResetStation}
                    className="h-9 px-4 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/80 cursor-pointer gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancel &amp; Check Another Team</span>
                  </Button>
                </div>
              </div>
            )}

            {/* =====================================================================
                RECORDED CONFIRMATION STATE (Shows state + timestamp + UNDO ACTION)
               ===================================================================== */}
            {recordedState && (
              <div className="space-y-4 pt-1 animate-in fade-in-50 duration-200">
                <div
                  className={cn(
                    "p-5 rounded-xl border text-center space-y-3",
                    recordedState.result === "PASS"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-950 dark:text-rose-100"
                  )}
                >
                  <div className="flex items-center justify-center gap-2">
                    {recordedState.result === "PASS" ? (
                      <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-7 w-7 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    )}
                    <span className="text-2xl font-black uppercase tracking-tight">
                      {recordedState.result === "PASS" ? "PASS RECORDED" : "FAIL RECORDED"}
                    </span>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 text-xs font-mono opacity-80">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Recorded at {recordedState.timestamp}</span>
                  </div>

                  {recordedState.details && (
                    <p className="text-xs font-medium opacity-90">
                      {recordedState.details}
                    </p>
                  )}

                  {/* UNDO MISCLICK ACTION */}
                  <div className="pt-2 border-t border-border/40 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isUndoing}
                      onClick={handleUndoMisclick}
                      className="h-9 px-3.5 text-xs font-bold text-amber-800 dark:text-amber-300 border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer gap-1.5"
                    >
                      {isUndoing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Undoing Misclick…</span>
                        </>
                      ) : (
                        <>
                          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Undo Misclick / Revert Decision</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* =====================================================================
                POST-DECISION / NOT-AUTHORIZED ACTION: Check Another Team
               ===================================================================== */}
            {(!isAuthorized || recordedState) && (
              <div className="pt-2">
                <Button
                  type="button"
                  onClick={handleResetStation}
                  className="w-full h-14 text-sm font-bold tracking-wide rounded-xl cursor-pointer shadow-xs transition-transform active:scale-[0.99] flex items-center justify-center gap-2"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Check Another Team</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Rules Navigation: Fixed Bottom Bar */}
      <div className="mt-8">
        <OperatorRulesDrawer />
      </div>

      {/* Station Switcher Modal */}
      <StationSwitcherModal
        isOpen={isSwitcherOpen}
        onClose={() => setIsSwitcherOpen(false)}
        currentStation={activeStation}
        onStationSwitched={(newStation) => setActiveStation(newStation)}
      />
    </div>
  );
}
