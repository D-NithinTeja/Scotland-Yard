"use client";

import Link from "next/link";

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
      className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 sm:p-8 max-w-lg mx-auto text-center space-y-6"
    >
      <div className="w-16 h-16 bg-green-100 text-green-700 rounded-full flex items-center justify-center mx-auto text-3xl font-black shadow-xs">
        ✓
      </div>

      <div className="space-y-2">
        <h2
          data-testid="release-success-heading"
          className="text-2xl sm:text-3xl font-black text-green-800 tracking-tight"
        >
          STAGE {stageNumber} COMPLETE — {transitionedAtIst}
        </h2>

        <p className="text-sm font-semibold text-gray-700">
          {alreadyReleased
            ? `Stage ${stageNumber} was already released. Team is authorized for Stage ${nextStage}.`
            : `Stage ${nextStage} is now released for Team ${teamId}.`}
        </p>

        <p className="text-xs text-gray-500">
          Database record saved. Team may now proceed to Stage {nextStage} stations.
        </p>
      </div>

      <div className="pt-2">
        {onDone ? (
          <button
            type="button"
            data-testid="return-team-button"
            onClick={onDone}
            className="w-full py-4 px-6 rounded-2xl bg-gray-900 hover:bg-black active:bg-gray-800 text-white font-extrabold text-sm tracking-wide shadow-md transition-all cursor-pointer"
          >
            RETURN TO TEAM OVERVIEW
          </button>
        ) : (
          <Link
            href={`/pavilion/team/${encodeURIComponent(teamId)}`}
            data-testid="return-team-button"
            className="inline-block w-full py-4 px-6 rounded-2xl bg-gray-900 hover:bg-black active:bg-gray-800 text-white font-extrabold text-sm tracking-wide shadow-md transition-all text-center"
          >
            RETURN TO TEAM OVERVIEW
          </Link>
        )}
      </div>
    </div>
  );
}
