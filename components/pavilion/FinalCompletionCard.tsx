"use client";

import { useState } from "react";
import Link from "next/link";
import type { VerificationLocation } from "./CardVerificationForm";
import type { FinalCompletionResult } from "@/lib/pavilion/recordFinalCompletion";

export interface FinalCompletionCardProps {
  teamId: string;
  stage3Locations: VerificationLocation[];
  initialFinishedAt?: string | null;
  initialFinishedAtIst?: string | null;
  onFinishSuccess?: (result: FinalCompletionResult) => void;
}

/**
 * FinalCompletionCard — Pavilion UI for physical card verification of Stage 3
 * and official event finish recording.
 *
 * Requirements satisfied:
 *   - FR-034: Stage 3 verified completion unlocks final finish recording
 *   - FR-059: Timestamp displayed in official IST format with second precision
 *   - NFR-013: Mobile-friendly touch targets
 *   - RULE-020: Server timestamp is immutable; no edit/cancel after recording
 *   - RULE-021: Atomic and idempotent recording
 */
export function FinalCompletionCard({
  teamId,
  stage3Locations,
  initialFinishedAt = null,
  initialFinishedAtIst = null,
  onFinishSuccess,
}: FinalCompletionCardProps) {
  const [stickers, setStickers] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [finishedAtUtc, setFinishedAtUtc] = useState<string | null>(
    initialFinishedAt || null
  );
  const [finishedAtIst, setFinishedAtIst] = useState<string | null>(
    initialFinishedAtIst || null
  );
  const [isFinished, setIsFinished] = useState<boolean>(Boolean(initialFinishedAt));

  const handleStickerToggle = (code: string, checked: boolean) => {
    setStickers((prev) => ({
      ...prev,
      [code]: checked,
    }));
  };

  // Check whether all required Stage 3 stickers are verified
  const allStickersChecked =
    stage3Locations.length > 0 &&
    stage3Locations.every((loc) => Boolean(stickers[loc.location_code]));

  const canRecordFinish = allStickersChecked && !isSubmitting && !isFinished;

  const handleRecordFinish = async () => {
    if (!canRecordFinish) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/pavilion/final-completion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_id: teamId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to record final completion.");
      }

      setFinishedAtUtc(data.finished_at_utc);
      setFinishedAtIst(data.finished_at_ist);
      setIsFinished(true);

      if (onFinishSuccess) {
        onFinishSuccess(data);
      }
    } catch (err: any) {
      setError(
        err instanceof Error
          ? err.message
          : "Error recording final finish. Please retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // If already finished or successfully recorded
  if (isFinished) {
    const timeDisplay = finishedAtIst || finishedAtUtc || "Recorded";
    const isAlreadyRecorded = Boolean(initialFinishedAt);

    return (
      <div
        data-testid="final-completion-success"
        className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 sm:p-8 max-w-lg mx-auto text-center space-y-6"
      >
        <div className="w-16 h-16 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center mx-auto text-3xl font-black shadow-xs">
          🏆
        </div>

        <div className="space-y-2">
          <h2
            data-testid="finished-heading"
            className="text-2xl sm:text-3xl font-black text-purple-900 tracking-tight"
          >
            FINISHED — Official time: {timeDisplay}
          </h2>

          <p
            data-testid="already-recorded-notice"
            className="text-sm font-semibold text-gray-700"
          >
            {isAlreadyRecorded
              ? `Already recorded — ${timeDisplay}`
              : `Official finish recorded for Team ${teamId}.`}
          </p>

          <p className="text-xs text-gray-500">
            Database record saved with immutable server timestamp. No changes permitted.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href={`/pavilion/team/${encodeURIComponent(teamId)}`}
            data-testid="return-team-button"
            className="inline-block w-full py-4 px-6 rounded-2xl bg-gray-900 hover:bg-black active:bg-gray-800 text-white font-extrabold text-sm tracking-wide shadow-md transition-all text-center"
          >
            RETURN TO TEAM OVERVIEW
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="final-completion-card"
      className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 sm:p-8 max-w-2xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="border-b border-gray-100 pb-4">
        <span className="text-2xs font-bold uppercase tracking-wider text-purple-700 block">
          Final Event Verification
        </span>
        <h1 className="text-2xl font-black text-gray-900 tracking-tight mt-1">
          Record Official Finish — Team {teamId}
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Verify physical stickers for both Stage 3 locations before recording the official finish.
        </p>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          data-testid="error-banner"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-600 font-bold ml-2 underline text-2xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Stage 3 Physical Card Verification Checkboxes */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
          Stage 3 Physical Card Check
        </h2>

        {stage3Locations.map((loc) => {
          const hasSticker = Boolean(stickers[loc.location_code]);

          return (
            <div
              key={loc.location_code}
              data-testid={`stage3-check-${loc.location_code}`}
              className={`p-5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                hasSticker
                  ? "bg-purple-50/70 border-purple-300"
                  : "bg-gray-50 border-gray-200"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-base font-black px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-900 shadow-2xs">
                  {loc.location_code}
                </span>
                <div>
                  <h3 className="font-bold text-sm text-gray-900">
                    {loc.location_name}
                  </h3>
                  <p className="text-2xs text-gray-500">
                    Database: <span className="font-bold text-green-700">COMPLETE ✓</span>
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs hover:bg-gray-50 select-none">
                <input
                  type="checkbox"
                  data-testid={`checkbox-sticker-${loc.location_code}`}
                  checked={hasSticker}
                  onChange={(e) =>
                    handleStickerToggle(loc.location_code, e.target.checked)
                  }
                  className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500 cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-800">
                  Sticker present on card?
                </span>
              </label>
            </div>
          );
        })}
      </div>

      {/* Instructions */}
      <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl text-xs text-amber-950 space-y-1">
        <p className="font-bold text-2xs uppercase tracking-wider text-amber-800">
          Official Finish Rules (RULE-020 / RULE-021)
        </p>
        <p>
          Once recorded, the official finish timestamp is immutable and server-generated.
          Ensure physical card verification is complete.
        </p>
      </div>

      {/* Confirmation Action */}
      <div className="pt-2">
        <button
          type="button"
          data-testid="record-finish-button"
          disabled={!canRecordFinish}
          onClick={handleRecordFinish}
          className={`w-full py-4 px-6 rounded-2xl font-black text-base tracking-wide shadow-md transition-all text-center flex items-center justify-center gap-2 ${
            canRecordFinish
              ? "bg-purple-600 hover:bg-purple-700 active:bg-purple-800 text-white cursor-pointer shadow-purple-600/20 hover:shadow-lg"
              : "bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-200 shadow-none"
          }`}
        >
          {isSubmitting ? (
            <>
              <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Recording Official Finish...</span>
            </>
          ) : (
            <span>RECORD OFFICIAL FINISH</span>
          )}
        </button>
      </div>
    </div>
  );
}
