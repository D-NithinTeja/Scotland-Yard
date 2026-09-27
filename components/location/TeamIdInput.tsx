"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const TEAM_ID_REGEX = /^[WMD][0-9]{3}$/;

export interface TeamIdInputProps {
  onValidSubmit?: (teamId: string) => void;
}

export function TeamIdInput({ onValidSubmit }: TeamIdInputProps = {}) {
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    const cleanId = teamId.trim().toUpperCase();

    if (!cleanId) {
      setError("Please enter a Team ID.");
      return;
    }

    if (!TEAM_ID_REGEX.test(cleanId)) {
      setError(
        "Invalid Team ID format. Expected W, M, or D followed by 3 digits (e.g. W001, M002, D003)."
      );
      return;
    }

    setError(null);
    setIsLoading(true);
    if (onValidSubmit) {
      onValidSubmit(cleanId);
    } else {
      router.push(`/location/team/${encodeURIComponent(cleanId)}`);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="team-id" className="text-xs font-semibold">
            Enter Team ID
          </Label>
          {/* <span className="text-2xs font-mono text-muted-foreground">
            W / M / D + 3 digits
          </span> */}
        </div>

        <input
          id="team-id"
          name="team_id"
          type="text"
          data-testid="team-id-input"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          value={teamId}
          onChange={(e) => {
            setTeamId(e.target.value.toUpperCase());
            if (error) setError(null);
          }}
          placeholder="e.g. W001, M002, D003…"
          className="w-full text-center sm:text-left font-mono text-2xl font-bold uppercase tracking-widest px-4 py-3 rounded-lg border border-input bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring transition-colors text-foreground shadow-2xs placeholder:text-muted-foreground/60 placeholder:text-base placeholder:tracking-normal placeholder:font-sans"
        />

        {/* Route legend guide chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          <span>Routes:</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-foreground border border-border text-2xs font-semibold">
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            W (White)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-900 dark:text-amber-200 border border-amber-500/20 text-2xs font-semibold">
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            M (Milk)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-slate-100 border border-slate-700 text-2xs font-semibold">
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            D (Dark)
          </span>
        </div>

        {error && (
          <Alert variant="destructive" aria-live="polite" data-testid="team-id-error">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
          </Alert>
        )}
      </div>

      <Button
        type="submit"
        data-testid="check-team-button"
        disabled={isLoading}
        size="lg"
        className="w-full h-12 text-sm font-bold tracking-wide cursor-pointer"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin mr-1.5" aria-hidden="true" />
            <span>CHECKING TEAM…</span>
          </>
        ) : (
          <>
            <span>CHECK TEAM</span>
            <ArrowRight className="h-4 w-4 ml-1" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
