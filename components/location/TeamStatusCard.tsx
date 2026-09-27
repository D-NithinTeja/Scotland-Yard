"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, XCircle, Users } from "lucide-react";
import type { EligibilityResult } from "@/lib/eligibility/checkEligibility";
import { AuthorizationBadge } from "./AuthorizationBadge";
import { RemedialAlert } from "./RemedialAlert";
import { UndoActionButton } from "./UndoActionButton";
import { getTeamDisplayName } from "@/lib/teams/teamName";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface TeamStatusCardProps {
  eligibility: EligibilityResult;
}

export function TeamStatusCard({ eligibility }: TeamStatusCardProps) {
  const {
    authorized,
    status,
    reason,
    operator_message,
    participant_message,
    team,
    pending_remedials,
    station,
  } = eligibility;

  const isPlayable = authorized && team;
  const isTeamNotFound = reason === "TEAM_NOT_FOUND" || !team;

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
      {/* 1. Primary Authorization Display */}
      <Card className="shadow-xs">
        <CardHeader className="pb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
            <div>
              <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
                Station Check-In · {station}
              </span>
              <div className="flex flex-wrap items-center gap-3 mt-1">
                <div>
                  <h1
                    data-testid="team-id-heading"
                    className="font-mono text-3xl font-bold tracking-tight text-foreground"
                  >
                    {team ? team.team_id : "Team Unknown"}
                  </h1>
                  {team && (
                    <p className="text-sm font-medium text-muted-foreground mt-0.5">
                      {getTeamDisplayName(team)}
                    </p>
                  )}
                </div>
                <AuthorizationBadge status={status} />
              </div>
            </div>

            <Link
              href="/location"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs self-start sm:self-auto")}
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Check Another Team
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* 2. Authorization Details / Feedback */}
          <div>
            {!authorized ? (
              /* NOT AUTHORIZED STATE */
              <div
                data-testid="not-authorized-container"
                className="space-y-4"
              >
                {/* Participant-Facing Display (Large, high-contrast) */}
                <div className="p-6 rounded-xl bg-destructive/10 border border-destructive/30 text-center space-y-1">
                  <XCircle className="h-10 w-10 text-destructive mx-auto" aria-hidden="true" />
                  <p
                    data-testid="participant-message"
                    className="text-2xl font-bold tracking-tight text-destructive uppercase"
                  >
                    {isTeamNotFound ? "Team ID not found" : participant_message || "Wrong Location"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isTeamNotFound
                      ? "The entered Team ID does not exist in the system. Check the team's route card for the correct ID."
                      : "This station is not the next required stop for this team."}
                  </p>
                </div>

                {/* Operator-Facing Diagnostic */}
                <div className="p-4 rounded-lg bg-muted/60 border border-border">
                  <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                    Operator Diagnostic:
                  </span>
                  <p
                    data-testid="operator-message"
                    className="text-sm font-semibold text-foreground"
                  >
                    {operator_message}
                  </p>

                  {/* Controlled override for accidental pass if already marked completed at this station */}
                  {reason === "ALREADY_COMPLETED" && team && (
                    <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                      <span className="text-2xs text-muted-foreground">
                        Was this marked completed by mistake?
                      </span>
                      <UndoActionButton
                        teamId={team.team_id}
                        actionToUndo="PASS"
                        stationCode={station}
                        label="Undo Accidental Pass"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* AUTHORIZED STATE */
              <div data-testid="authorized-container" className="space-y-4">
                <div
                  className={`p-4 rounded-xl border ${
                    status === "AUTHORIZED_AS_REMEDIAL"
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-200"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                  }`}
                >
                  <p
                    data-testid="operator-message"
                    className="text-sm font-semibold"
                  >
                    {operator_message}
                  </p>
                  <p className="text-xs opacity-80 mt-1">
                    Physical presence of all 3 registered team members must be verified
                    before starting the attempt.
                  </p>
                </div>

                {/* START GAME Button & Back Option */}
                {isPlayable && (
                  <div className="space-y-2">
                    <Link
                      href={`/location/team/${encodeURIComponent(team.team_id)}/game`}
                      data-testid="start-game-button"
                      className={cn(
                        buttonVariants({ variant: "success", size: "lg" }),
                        "w-full h-12 text-base font-bold tracking-wide justify-center shadow-xs"
                      )}
                    >
                      <span>START GAME</span>
                      <ArrowRight className="h-4 w-4 ml-1" aria-hidden="true" />
                    </Link>

                    <Link
                      href="/location"
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "w-full text-xs font-semibold text-muted-foreground hover:text-foreground justify-center gap-1.5"
                      )}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancel &amp; Check Another Team</span>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Team Identity & Participant Verification */}
          {team && (
            <div className="pt-4 border-t border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Route:
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold border ${getRouteBadgeVariant(team.route)}`}>
                    {team.route}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground ml-2">
                    Current State:
                  </span>
                  <Badge variant="secondary" className="font-mono text-xs">
                    Stage {team.current_stage}
                  </Badge>
                </div>

                <Badge variant="outline" className="text-2xs text-amber-800 dark:text-amber-300 border-amber-300">
                  <Users className="h-3 w-3 mr-1 inline" aria-hidden="true" />
                  Verify 3 members present
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {team.participants.map((p, idx) => (
                  <div
                    key={idx}
                    data-testid={`participant-card-${idx}`}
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
          )}
        </CardContent>
      </Card>

      {/* 4. Remedial Alert Banner */}
      <RemedialAlert pendingRemedials={pending_remedials} />
    </div>
  );
}
