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
    <div className="bg-card rounded-2xl shadow-xs border border-border p-5 sm:p-7">
      {/* Header */}
      <div className="mb-6 pb-4 border-b border-border">
        <h2 className="text-xl font-bold text-foreground">
          Issue Replacement Route Card
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Official recording desk for lost, damaged, or wet route cards. A reason must
          be documented for every replacement card issued.
        </p>
      </div>

      {/* Success Banner */}
      {successData && (
        <div
          role="status"
          data-testid="replacement-success-banner"
          className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-950 dark:text-emerald-200 mb-6 shadow-2xs"
        >
          <div className="flex items-start gap-3">
            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 shrink-0">✓</span>
            <div>
              <p className="font-bold text-sm text-emerald-950 dark:text-emerald-200">
                REPLACEMENT CARD #{successData.replacement_number} ISSUED —{" "}
                {successData.reason} — {successData.issued_at_ist}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-1">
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
          className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive mb-6 text-xs flex items-start gap-2"
        >
          <span className="font-bold text-destructive">✗</span>
          <span>{error}</span>
        </div>
      )}

      {/* Issuance Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="replacement-reason"
            className="block text-xs font-bold uppercase tracking-wider text-foreground mb-1.5"
          >
            Reason for Replacement <span className="text-destructive">*</span>
          </label>
          <p className="text-xs text-muted-foreground mb-2">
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
            placeholder="e.g. Card damaged by rain; stickers on Stage 1 still legible…"
            className="w-full px-4 py-2.5 border border-input rounded-xl text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all bg-background text-foreground resize-y"
            required
            disabled={isSubmitting}
          />
        </div>

        <div>
          <button
            type="submit"
            data-testid="submit-replacement-button"
            disabled={isSubmitDisabled}
            className={`w-full sm:w-auto px-6 py-3.5 rounded-xl font-bold text-sm tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
              isSubmitDisabled
                ? "bg-muted text-muted-foreground cursor-not-allowed border border-border"
                : "bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.99]"
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full" />
                <span>Issuing replacement card…</span>
              </>
            ) : (
              <span>ISSUE REPLACEMENT CARD #{currentNextNumber}</span>
            )}
          </button>
        </div>
      </form>

      {/* Previous Replacements History */}
      <div className="mt-8 pt-6 border-t border-border">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Previous Replacement Cards for {teamId} ({replacements.length})
          </h3>
          {replacements.length > 0 && (
            <span className="text-2xs font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-900 dark:text-amber-300 border border-amber-500/30">
              {replacements.length} {replacements.length === 1 ? "replacement" : "replacements"} recorded
            </span>
          )}
        </div>

        {replacements.length === 0 ? (
          <p
            data-testid="no-previous-replacements"
            className="text-xs text-muted-foreground italic bg-muted/30 p-4 rounded-xl border border-border"
          >
            No replacement cards have been issued yet for this team.
          </p>
        ) : (
          <div className="space-y-2.5" data-testid="previous-replacements-list">
            {replacements.map((r) => (
              <div
                key={r.id || r.replacement_number}
                data-testid={`replacement-item-${r.replacement_number}`}
                className="p-3.5 rounded-xl bg-muted/40 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start sm:items-center gap-2.5">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-900 dark:text-amber-300 border border-amber-500/30 shrink-0">
                    Card #{r.replacement_number}
                  </span>
                  <span className="text-xs font-medium text-foreground">
                    {r.reason}
                  </span>
                </div>
                <span className="text-xs font-mono text-muted-foreground shrink-0">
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

