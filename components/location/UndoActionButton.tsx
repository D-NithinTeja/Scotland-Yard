"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Undo2, AlertTriangle, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { LocationCode } from "@/lib/teams/getTeamStatus";
import { cn } from "@/lib/utils";

export interface UndoActionButtonProps {
  teamId: string;
  actionToUndo: "PASS" | "FAIL";
  stationCode: LocationCode;
  redirectUrl?: string;
  label?: string;
  className?: string;
  onSuccess?: () => void;
}

export function UndoActionButton({
  teamId,
  actionToUndo,
  stationCode,
  redirectUrl,
  label,
  className,
  onSuccess,
}: UndoActionButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const defaultButtonLabel =
    label || (actionToUndo === "PASS" ? "Accidental Pass? Undo Action" : "Accidental Fail? Undo Action");

  async function handleConfirmUndo() {
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/location/undo-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId,
          action_to_undo: actionToUndo,
          station: stationCode,
          reason: reason.trim() || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to undo action.");
      }

      setIsOpen(false);
      if (onSuccess) {
        onSuccess();
      }
      if (redirectUrl) {
        router.push(redirectUrl);
      } else {
        router.push(`/location/team/${encodeURIComponent(teamId)}`);
      }
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Failed to undo action. Please retry.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-testid={`undo-${actionToUndo.toLowerCase()}-button`}
        onClick={() => {
          setError(null);
          setReason("");
          setIsOpen(true);
        }}
        className={cn(
          "text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer",
          className
        )}
      >
        <Undo2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
        {defaultButtonLabel}
      </Button>

      {/* Confirmation Modal */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="undo-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-lg space-y-4 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="undo-modal-title" className="text-base font-bold text-foreground">
                    Confirm Override: Undo {actionToUndo}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Team <span className="font-mono font-bold">{teamId}</span> · Station {stationCode}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  if (!isSubmitting) setIsOpen(false);
                }}
                disabled={isSubmitting}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {actionToUndo === "PASS"
                ? "This will cancel the recorded PASS completion for this team, allowing them to retry this station. An immutable audit trail entry will be created."
                : "This will remove the recorded failure for this team, cancelling any pending remedial assignment. An immutable audit trail entry will be created."}
            </p>

            <div className="space-y-1.5">
              <label htmlFor="undo-reason" className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground block">
                Reason for override (optional):
              </label>
              <input
                id="undo-reason"
                type="text"
                placeholder="e.g. Accidental click by operator"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription className="text-xs">{error}</AlertDescription>
              </Alert>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsOpen(false)}
                disabled={isSubmitting}
                className="text-xs"
              >
                Cancel
              </Button>

              <Button
                type="button"
                variant="destructive"
                size="sm"
                data-testid="confirm-undo-button"
                onClick={handleConfirmUndo}
                disabled={isSubmitting}
                className="text-xs font-semibold"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Undoing...
                  </>
                ) : (
                  `Confirm Undo ${actionToUndo}`
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
