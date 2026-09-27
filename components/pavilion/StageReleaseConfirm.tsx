"use client";

import Link from "next/link";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface StageReleaseConfirmProps {
  teamId: string;
  stageNumber: number;
  transitionedAtIst: string;
  alreadyReleased?: boolean;
  onDone?: () => void;
}

/**
 * StageReleaseConfirm — Displays the official stage release confirmation.
 *
 * Requirements satisfied:
 *   - FR-030: Stage release confirmation display
 *   - FR-032: Idempotent stage release display
 *   - FR-059: Timestamp displayed in official IST format
 *   - NFR-013: Accessible mobile-first buttons
 */
export function StageReleaseConfirm({
  teamId,
  stageNumber,
  transitionedAtIst,
  alreadyReleased = false,
  onDone,
}: StageReleaseConfirmProps) {
  const nextStage = stageNumber + 1;

  return (
    <div
      data-testid="stage-release-confirm"
      className="bg-card rounded-2xl shadow-xs border border-border p-6 sm:p-8 max-w-lg mx-auto text-center space-y-6"
    >
      <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/20 shadow-xs">
        <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <h2
          data-testid="release-success-heading"
          className="text-2xl sm:text-3xl font-black text-emerald-800 dark:text-emerald-300 tracking-tight"
        >
          STAGE {stageNumber} COMPLETE — {transitionedAtIst}
        </h2>

        <p className="text-sm font-semibold text-foreground">
          {alreadyReleased
            ? `Stage ${stageNumber} was already released. Team is authorized for Stage ${nextStage}.`
            : `Stage ${nextStage} is now released for Team ${teamId}.`}
        </p>

        <p className="text-xs text-muted-foreground">
          Database record saved. Team may now proceed to Stage {nextStage} stations.
        </p>
      </div>

      <div className="pt-2">
        {onDone ? (
          <Button
            type="button"
            data-testid="return-team-button"
            onClick={onDone}
            className="w-full h-14 rounded-2xl font-extrabold text-sm tracking-wide shadow-xs cursor-pointer gap-2"
          >
            <span>RETURN TO TEAM OVERVIEW</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            asChild
            className="w-full h-14 rounded-2xl font-extrabold text-sm tracking-wide shadow-xs cursor-pointer gap-2"
          >
            <Link
              href={`/pavilion/team/${encodeURIComponent(teamId)}`}
              data-testid="return-team-button"
            >
              <span>RETURN TO TEAM OVERVIEW</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}

