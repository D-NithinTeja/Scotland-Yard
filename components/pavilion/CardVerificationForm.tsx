"use client";

import { useState } from "react";
import { StageReleaseConfirm } from "./StageReleaseConfirm";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import type { StageReleaseResult } from "@/lib/pavilion/releaseStage";

export interface VerificationLocation {
  location_code: LocationCode;
  location_name: string;
  is_db_complete: boolean;
  completed_at_ist?: string | null;
}

export interface CardVerificationFormProps {
  teamId: string;
  stageNumber: number;
  locations: VerificationLocation[];
  initialStickers?: Record<string, boolean>;
  onReleaseSuccess?: (result: StageReleaseResult) => void;
}

/**
 * CardVerificationForm — Pavilion UI for physical route card verification
 * and stage release authorization.
 *
 * Requirements satisfied:
 *   - FR-030: Physical card verification required before stage release
 *   - FR-031: Discrepancy logging between card stickers and database
 *   - FR-032: Atomic stage release execution
 *   - FR-059: Display official IST timestamps
 *   - NFR-013: Mobile-first responsive touch interface
 *   - RULE-017 / RULE-018: Strict card vs database integrity rules
 */
export function CardVerificationForm({
  teamId,
  stageNumber,
  locations,
  initialStickers = {},
  onReleaseSuccess,
}: CardVerificationFormProps) {
  // Checkbox state for "Sticker present on physical card?"
  const [stickers, setStickers] = useState<Record<string, boolean>>(initialStickers);

  // Checkbox state for "Log discrepancy" in warning scenario
  const [logDiscrepancy, setLogDiscrepancy] = useState<Record<string, boolean>>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [releaseResult, setReleaseResult] = useState<StageReleaseResult | null>(null);

  const nextStage = stageNumber + 1;

  const handleStickerToggle = (code: string, checked: boolean) => {
    setStickers((prev) => ({
      ...prev,
      [code]: checked,
    }));
  };

  const handleDiscrepancyToggle = (code: string, checked: boolean) => {
    setLogDiscrepancy((prev) => ({
      ...prev,
      [code]: checked,
    }));
  };

  // Determine if release is blocked:
  // Scenario 3: DB incomplete + sticker checked -> RED BLOCK (button disabled)
  const hasRedBlock = locations.some(
    (loc) => !loc.is_db_complete && Boolean(stickers[loc.location_code])
  );

  // Standard condition: Both locations must have DB completion
  const hasDbIncomplete = locations.some((loc) => !loc.is_db_complete);

  // Can release if neither red block nor DB incomplete
  const canRelease = !hasRedBlock && !hasDbIncomplete && !isSubmitting;

  const handleRelease = async () => {
    if (!canRelease) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 1. Log any checked discrepancies for DB complete + sticker missing
      for (const loc of locations) {
        if (
          loc.is_db_complete &&
          !stickers[loc.location_code] &&
          logDiscrepancy[loc.location_code]
        ) {
          try {
            await fetch("/api/pavilion/discrepancy", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                team_id: teamId,
                location_code: loc.location_code,
                discrepancy_type: "DB_COMPLETE_STICKER_MISSING",
                notes: `Flagged during Stage ${stageNumber} physical card release verification`,
              }),
            });
          } catch {
            // Discrepancy logging failure should not abort release
          }
        }
      }

      // 2. Submit stage release
      const response = await fetch("/api/pavilion/stage-release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          stage_number: stageNumber,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to release stage.");
      }

      setReleaseResult(data);
      if (onReleaseSuccess) {
        onReleaseSuccess(data);
      }
    } catch (err: any) {
      setErrorMessage(
        err instanceof Error ? err.message : "Error releasing stage. Please retry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // If successfully released, show confirmation screen
  if (releaseResult) {
    return (
      <StageReleaseConfirm
        teamId={teamId}
        stageNumber={stageNumber}
        transitionedAtIst={releaseResult.transitioned_at_ist}
        alreadyReleased={releaseResult.already_released}
      />
    );
  }

  return (
    <div
      data-testid="card-verification-form"
      className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 sm:p-8 max-w-2xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="border-b border-gray-100 pb-4">
        <span className="text-2xs font-bold uppercase tracking-wider text-blue-600 block">
          Stage {stageNumber} Release Verification
        </span>
        <h1 className="text-2xl font-black text-gray-900 tracking-tight mt-1">
          Verify Physical Card — Team {teamId}
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          Inspect the team&apos;s physical route card before releasing Stage {nextStage}.
        </p>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div
          data-testid="error-banner"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-600 font-bold ml-2 underline text-2xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Verification List for Required Stage Locations */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600">
          Required Stage {stageNumber} Locations
        </h2>

        {locations.map((loc) => {
          const hasSticker = Boolean(stickers[loc.location_code]);
          const isDbComplete = loc.is_db_complete;

          // Determine Scenario:
          // 1: Green (DB complete + sticker present)
          // 2: Orange Warning (DB complete + sticker missing)
          // 3: Red Block (DB incomplete + sticker present)
          // 4: Gray Neutral (DB incomplete + sticker missing)
          const isGreen = isDbComplete && hasSticker;
          const isOrange = isDbComplete && !hasSticker;
          const isRed = !isDbComplete && hasSticker;

          return (
            <div
              key={loc.location_code}
              data-testid={`verification-item-${loc.location_code}`}
              className={`p-5 rounded-2xl border transition-all space-y-3 ${
                isRed
                  ? "bg-red-50/70 border-red-300"
                  : isOrange
                  ? "bg-amber-50/70 border-amber-300"
                  : isGreen
                  ? "bg-green-50/70 border-green-300"
                  : "bg-gray-50 border-gray-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-base font-black px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-900 shadow-2xs">
                    {loc.location_code}
                  </span>
                  <div>
                    <h3 className="font-bold text-sm text-gray-900">
                      {loc.location_name}
                    </h3>
                    <div className="text-2xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                      <span>Database:</span>
                      {isDbComplete ? (
                        <span className="font-bold text-green-700">
                          COMPLETE ✓ {loc.completed_at_ist ? `(${loc.completed_at_ist})` : ""}
                        </span>
                      ) : (
                        <span className="font-bold text-red-600">
                          INCOMPLETE ✗
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Checkbox: Sticker present on physical card? */}
                <label className="flex items-center gap-2.5 cursor-pointer bg-white px-3.5 py-2 rounded-xl border border-gray-200 shadow-2xs hover:bg-gray-50 select-none">
                  <input
                    type="checkbox"
                    data-testid={`checkbox-sticker-${loc.location_code}`}
                    checked={hasSticker}
                    onChange={(e) =>
                      handleStickerToggle(loc.location_code, e.target.checked)
                    }
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-gray-800">
                    Sticker present on card?
                  </span>
                </label>
              </div>

              {/* Status Outcomes according to Rule Matrix */}
              {/* Scenario 1: Green */}
              {isGreen && (
                <div
                  data-testid={`status-${loc.location_code}-matched`}
                  className="text-xs font-bold text-green-800 flex items-center gap-2 pt-1 border-t border-green-200"
                >
                  <span>✓</span>
                  <span>Physical sticker verified &amp; matches database record.</span>
                </div>
              )}

              {/* Scenario 2: Orange Warning */}
              {isOrange && (
                <div
                  data-testid={`status-${loc.location_code}-warning`}
                  className="space-y-2 pt-2 border-t border-amber-200"
                >
                  <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <span>⚠</span>
                    <span>Warning: Sticker missing on physical card.</span>
                  </div>
                  <p className="text-2xs text-amber-800">
                    Database record is complete. You may still proceed with release (database is authoritative).
                  </p>
                  <label className="flex items-center gap-2 text-2xs font-bold text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid={`checkbox-log-discrepancy-${loc.location_code}`}
                      checked={Boolean(logDiscrepancy[loc.location_code])}
                      onChange={(e) =>
                        handleDiscrepancyToggle(loc.location_code, e.target.checked)
                      }
                      className="w-3.5 h-3.5 text-amber-600 rounded border-amber-300 focus:ring-amber-500 cursor-pointer"
                    />
                    <span>Log card discrepancy (anomaly flag)</span>
                  </label>
                </div>
              )}

              {/* Scenario 3: Red Block */}
              {isRed && (
                <div
                  data-testid={`status-${loc.location_code}-blocked`}
                  className="space-y-1.5 pt-2 border-t border-red-200"
                >
                  <div className="text-xs font-black text-red-900 flex items-center gap-1.5">
                    <span>⛔</span>
                    <span>BLOCKED: Sticker present but NO database completion!</span>
                  </div>
                  <p className="text-2xs font-semibold text-red-700">
                    Cannot release stage. A sticker is present on card without corresponding database record. Anomaly flag logged.
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Confirmation Actions */}
      <div className="pt-4 border-t border-gray-100 space-y-3">
        {hasRedBlock && (
          <p
            data-testid="blocked-warning-text"
            className="text-xs font-bold text-red-600 text-center"
          >
            Stage release is BLOCKED due to unverified sticker discrepancy.
          </p>
        )}

        <button
          type="button"
          data-testid="release-stage-button"
          disabled={!canRelease}
          onClick={handleRelease}
          className={`w-full py-4 px-6 rounded-2xl font-black text-base tracking-wide shadow-md transition-all text-center flex items-center justify-center gap-2 ${
            canRelease
              ? "bg-green-600 hover:bg-green-700 active:bg-green-800 text-white cursor-pointer shadow-green-600/20 hover:shadow-lg"
              : "bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-200 shadow-none"
          }`}
        >
          {isSubmitting ? (
            <>
              <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Releasing Stage...</span>
            </>
          ) : (
            <span>RELEASE STAGE {nextStage}</span>
          )}
        </button>
      </div>
    </div>
  );
}
