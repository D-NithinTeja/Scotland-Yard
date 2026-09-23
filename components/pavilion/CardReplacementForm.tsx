"use client";

import { useState } from "react";
import { toIST } from "@/lib/utils/time";

export interface PreviousReplacement {
  id: string;
  replacement_number: number;
  reason: string;
  issued_at: string;
  issued_by?: string;
}

export interface CardReplacementFormProps {
  teamId: string;
  nextReplacementNumber: number;
  initialReplacements?: PreviousReplacement[];
}

export function CardReplacementForm({
  teamId,
  nextReplacementNumber,
  initialReplacements = [],
}: CardReplacementFormProps) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    replacement_number: number;
    reason: string;
    issued_at_ist: string;
  } | null>(null);
  const [replacements, setReplacements] =
    useState<PreviousReplacement[]>(initialReplacements);
  const [currentNextNumber, setCurrentNextNumber] = useState(
    nextReplacementNumber
  );

  const isSubmitDisabled = isSubmitting || !reason.trim();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/pavilion/card-replacement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          reason: trimmedReason,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to record replacement card.");
      }

      setSuccessData({
        replacement_number: data.replacement_number,
        reason: trimmedReason,
        issued_at_ist: data.issued_at_ist,
      });

      setReplacements((prev) => [
        ...prev,
        {
          id: data.replacement_id,
          replacement_number: data.replacement_number,
          reason: trimmedReason,
          issued_at: new Date().toISOString(),
        },
      ]);

      setCurrentNextNumber(data.replacement_number + 1);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 sm:p-8">
      {/* Header */}
      <div className="mb-6 pb-4 border-b border-gray-100">
        <h2 className="text-xl font-bold text-gray-900">
          Issue Replacement Route Card
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Official recording desk for lost, damaged, or wet route cards. A reason must
          be documented for every replacement card issued.
        </p>
      </div>

      {/* Success Banner */}
      {successData && (
        <div
          role="status"
          data-testid="replacement-success-banner"
          className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-900 mb-6 shadow-2xs"
        >
          <div className="flex items-start gap-3">
            <span className="text-xl font-bold text-green-600 shrink-0">✓</span>
            <div>
              <p className="font-bold text-sm text-green-950">
                REPLACEMENT CARD #{successData.replacement_number} ISSUED —{" "}
                {successData.reason} — {successData.issued_at_ist}
              </p>
              <p className="text-xs text-green-800 mt-1">
                The replacement card has been officially registered in the audit log.
                Hand the replacement card to the team.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          data-testid="replacement-error-banner"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 mb-6 text-xs flex items-start gap-2"
        >
          <span className="font-bold text-red-600">✗</span>
          <span>{error}</span>
        </div>
      )}

      {/* Issuance Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="replacement-reason"
            className="block text-sm font-semibold text-gray-800 mb-1.5"
          >
            Reason for Replacement <span className="text-red-500">*</span>
          </label>
          <p className="text-xs text-gray-500 mb-2">
            State clearly why the card is being replaced (e.g. lost between SAC and
            LHC, card torn in rain, illegible writing).
          </p>
          <textarea
            id="replacement-reason"
            name="reason"
            rows={3}
            data-testid="replacement-reason-input"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Card damaged by rain; stickers on Stage 1 still legible."
            className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-gray-50/50 focus:bg-white resize-y"
            required
            disabled={isSubmitting}
          />
        </div>

        <div>
          <button
            type="submit"
            data-testid="submit-replacement-button"
            disabled={isSubmitDisabled}
            className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 ${
              isSubmitDisabled
                ? "bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-200"
                : "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white cursor-pointer shadow-blue-500/20"
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                <span>Issuing replacement card...</span>
              </>
            ) : (
              <span>ISSUE REPLACEMENT CARD #{currentNextNumber}</span>
            )}
          </button>
        </div>
      </form>

      {/* Previous Replacements History */}
      <div className="mt-8 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Previous Replacement Cards for {teamId} ({replacements.length})
          </h3>
          {replacements.length > 0 && (
            <span className="text-2xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
              {replacements.length} {replacements.length === 1 ? "replacement" : "replacements"} recorded
            </span>
          )}
        </div>

        {replacements.length === 0 ? (
          <p
            data-testid="no-previous-replacements"
            className="text-xs text-gray-500 italic bg-gray-50 p-4 rounded-xl border border-gray-100"
          >
            No replacement cards have been issued yet for this team.
          </p>
        ) : (
          <div className="space-y-2.5" data-testid="previous-replacements-list">
            {replacements.map((r) => (
              <div
                key={r.id || r.replacement_number}
                data-testid={`replacement-item-${r.replacement_number}`}
                className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start sm:items-center gap-2.5">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                    Card #{r.replacement_number}
                  </span>
                  <span className="text-xs font-medium text-gray-800">
                    {r.reason}
                  </span>
                </div>
                <span className="text-xs font-mono text-gray-500 shrink-0">
                  {toIST(r.issued_at)} IST
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
