"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function TeamLookupForm() {
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = teamId.trim().toUpperCase();
    if (!trimmed) {
      setError("Please enter a Team ID");
      return;
    }
    setError(null);
    setIsLoading(true);
    router.push(`/pavilion/team/${encodeURIComponent(trimmed)}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="team_id" className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Enter Team ID
          </Label>
          {/* <span className="text-2xs font-mono text-muted-foreground">
            W / M / D + 3 digits (e.g. W001)
          </span> */}
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            id="team_id"
            name="team_id"
            type="text"
            data-testid="team-id-input"
            value={teamId}
            disabled={isLoading}
            onChange={(e) => {
              setTeamId(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            placeholder="e.g. W001, M012, D003…"
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            className="flex-1 font-mono text-xl sm:text-2xl font-bold uppercase tracking-widest h-14 px-4 rounded-xl border-2 border-input bg-card focus-visible:ring-2 focus-visible:ring-primary shadow-2xs"
            autoFocus
            autoComplete="off"
            required
          />
          <Button
            type="submit"
            data-testid="team-lookup-button"
            disabled={isLoading}
            className="h-14 px-8 font-bold text-sm tracking-wide rounded-xl shrink-0 cursor-pointer shadow-xs transition-transform active:scale-[0.99] gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>LOOKING UP…</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>LOOK UP</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
        {error && (
          <Alert variant="destructive" aria-live="polite" data-testid="team-lookup-error">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
          </Alert>
        )}
      </div>
    </form>
  );
}

