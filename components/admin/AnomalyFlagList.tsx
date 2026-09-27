"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, CheckCircle2, RefreshCw, X, History, Check } from "lucide-react";

export interface AnomalyFlagItem {
  id: string;
  team_id: string;
  anomaly_type: string;
  description: string;
  detected_at: string;
  detected_at_ist: string;
  resolved: boolean;
  resolved_by?: string | null;
  resolved_at?: string | null;
  resolved_at_ist?: string | null;
}

interface AnomalyFlagListProps {
  initialFlags: AnomalyFlagItem[];
}

export function AnomalyFlagList({ initialFlags }: AnomalyFlagListProps) {
  const [flags, setFlags] = useState<AnomalyFlagItem[]>(initialFlags);
  const [filter, setFilter] = useState<"UNRESOLVED" | "RESOLVED" | "ALL">("UNRESOLVED");

  // Detection runner state
  const [detecting, setDetecting] = useState(false);
  const [detectBanner, setDetectBanner] = useState<string | null>(null);

  // Resolution modal state
  const [selectedFlag, setSelectedFlag] = useState<AnomalyFlagItem | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const filteredFlags = flags.filter((f) => {
    if (filter === "UNRESOLVED") return !f.resolved;
    if (filter === "RESOLVED") return f.resolved;
    return true;
  });

  const unresolvedCount = flags.filter((f) => !f.resolved).length;
  const resolvedCount = flags.filter((f) => f.resolved).length;

  function getAnomalyBadge(type: string) {
    switch (type) {
      case "COMPLETION_WITHOUT_ATTEMPT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800">
            Completion Without Attempt
          </span>
        );
      case "REMEDIAL_WITHOUT_ASSIGNMENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
            Remedial Without Assignment
          </span>
        );
      case "PREMATURE_STAGE_TRANSITION":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-orange-100 text-orange-900 border border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800">
            Premature Stage Transition
          </span>
        );
      case "PREMATURE_FINAL_COMPLETION":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-900 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800">
            Premature Finish Line
          </span>
        );
      case "SIMULTANEOUS_CONFLICTING_ACTIVITY":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-900 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
            Simultaneous Conflicting Activity
          </span>
        );
      case "DUPLICATE_COMPLETION":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-yellow-100 text-yellow-900 border border-yellow-200 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800">
            Duplicate Completion
          </span>
        );
      case "REPEATED_OVERRIDES":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-indigo-100 text-indigo-900 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800">
            Repeated Manual Overrides
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-muted text-muted-foreground border">
            {type}
          </span>
        );
    }
  }

  async function handleRunDetection() {
    setDetecting(true);
    setDetectBanner(null);
    try {
      const res = await fetch("/api/admin/anomalies/detect", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to run anomaly detection");

      // Refresh list
      const listRes = await fetch("/api/admin/anomalies");
      const listData = await listRes.json();
      if (listData.flags) {
        setFlags(listData.flags);
      }

      setDetectBanner(
        `Detection complete: ${data.detected_count} anomaly conditions evaluated. ${data.new_flags_count} new flags generated.`
      );
    } catch (err: any) {
      setDetectBanner(`Detection error: ${err.message}`);
    } finally {
      setDetecting(false);
    }
  }

  async function handleResolveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFlag) return;
    if (!resolutionNotes.trim()) {
      setResolveError("Resolution notes are required");
      return;
    }

    setResolving(true);
    setResolveError(null);

    try {
      const res = await fetch("/api/pavilion/resolve-flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flag_id: selectedFlag.id,
          resolution_notes: resolutionNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to resolve anomaly flag");

      // Update flag locally
      setFlags((prev) =>
        prev.map((f) =>
          f.id === selectedFlag.id
            ? { ...f, resolved: true, resolved_at_ist: "Just now" }
            : f
        )
      );

      setSelectedFlag(null);
      setResolutionNotes("");
    } catch (err: any) {
      setResolveError(err.message || "Failed to resolve flag");
    } finally {
      setResolving(false);
    }
  }

  return (
    <Card className="shadow-xs overflow-hidden">
      {/* Top Header Controls */}
      <CardHeader className="border-b pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base font-semibold">
            Operational Anomaly Flags ({filteredFlags.length})
          </CardTitle>
          <CardDescription className="text-xs mt-1">
            Automated detection of irregular game states and timing discrepancies. Informational for review.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filter Pills */}
          <div className="flex items-center gap-1 p-1 bg-muted rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setFilter("UNRESOLVED")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                filter === "UNRESOLVED"
                  ? "bg-background text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Unresolved ({unresolvedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("RESOLVED")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                filter === "RESOLVED"
                  ? "bg-background text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Resolved ({resolvedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                filter === "ALL"
                  ? "bg-background text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({flags.length})
            </button>
          </div>

          {/* Trigger Detection Button */}
          <Button
            type="button"
            onClick={handleRunDetection}
            disabled={detecting}
            data-testid="run-detect-btn"
            size="sm"
            className="h-8 gap-1.5 text-xs font-medium"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${detecting ? "animate-spin" : ""}`} />
            <span>{detecting ? "Running..." : "Run Detection Now"}</span>
          </Button>
        </div>
      </CardHeader>

      <div className="p-4 sm:p-6 space-y-4">
        {detectBanner && (
          <Alert role="status" className="bg-blue-50 border-blue-200 text-blue-900 text-xs flex items-center justify-between">
            <AlertDescription className="text-xs">{detectBanner}</AlertDescription>
            <button
              type="button"
              onClick={() => setDetectBanner(null)}
              className="text-blue-700 hover:text-blue-900 font-semibold p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </Alert>
        )}

        {filteredFlags.length === 0 ? (
          <div
            className="py-12 text-center text-muted-foreground text-sm border border-dashed rounded-lg"
            data-testid="anomaly-empty-state"
          >
            {filter === "UNRESOLVED"
              ? "No unresolved anomalies detected! System operation is normal."
              : "No anomaly records match the selected filter."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm" data-testid="anomaly-table">
              <thead className="bg-muted/50 text-muted-foreground font-medium border-b text-xs">
                <tr>
                  <th className="py-3 px-4">Team ID</th>
                  <th className="py-3 px-4">Anomaly Type</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Detected (IST)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {filteredFlags.map((flag) => (
                  <tr key={flag.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold">
                      <Link
                        href={`/admin/teams/${flag.team_id}/history`}
                        className="text-primary hover:underline"
                      >
                        {flag.team_id}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">{getAnomalyBadge(flag.anomaly_type)}</td>
                    <td className="py-3.5 px-4 text-xs max-w-sm">
                      {flag.description}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {flag.detected_at_ist}
                    </td>
                    <td className="py-3.5 px-4">
                      {flag.resolved ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium text-xs">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          Resolved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium text-xs">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                          Action Required
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <Button asChild variant="outline" size="sm" className="h-7 text-xs font-medium gap-1 px-2.5">
                        <Link href={`/admin/teams/${flag.team_id}/history`}>
                          <History className="h-3 w-3" />
                          History
                        </Link>
                      </Button>
                      {!flag.resolved && (
                        <Button
                          type="button"
                          variant="success"
                          size="sm"
                          onClick={() => {
                            setSelectedFlag(flag);
                            setResolutionNotes("");
                            setResolveError(null);
                          }}
                          data-testid={`resolve-flag-${flag.id}`}
                          className="h-7 text-xs font-medium gap-1 px-2.5"
                        >
                          <Check className="h-3 w-3" />
                          Mark Resolved
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Resolution Modal */}
      {selectedFlag && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-card text-card-foreground rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl border">
            <div>
              <h3 className="text-base font-semibold">
                Resolve Anomaly Flag
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Team <strong className="text-foreground">{selectedFlag.team_id}</strong>:{" "}
                {selectedFlag.anomaly_type}
              </p>
            </div>

            {resolveError && (
              <Alert variant="destructive" className="py-2.5 text-xs">
                <AlertDescription>{resolveError}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleResolveSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="resolve-notes"
                  className="block text-xs font-semibold mb-1"
                >
                  Resolution Explanation / Verification Notes <span className="text-destructive">*</span>
                </label>
                <textarea
                  id="resolve-notes"
                  rows={3}
                  required
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Explain why this anomaly was cleared (e.g. verified physically with Pavilion stickers, operator input confirmed)..."
                  className="w-full px-3 py-2 rounded-md border border-input bg-transparent text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedFlag(null)}
                  disabled={resolving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="success"
                  size="sm"
                  disabled={resolving || !resolutionNotes.trim()}
                  data-testid="confirm-resolve-btn"
                  className="font-medium"
                >
                  {resolving ? "Resolving..." : "Confirm Resolution"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Card>
  );
}
