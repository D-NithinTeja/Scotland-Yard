"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function TeamLookupForm() {
  const [teamId, setTeamId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = teamId.trim().toUpperCase();
    if (!trimmed) {
      setError("Please enter a Team ID");
      return;
    }
    setError(null);
    router.push(`/pavilion/team/${encodeURIComponent(trimmed)}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="team_id" className="text-xs font-semibold">
            Enter Team ID
          </Label>
          <span className="text-2xs font-mono text-muted-foreground">
            W / M / D + 3 digits
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            id="team_id"
            name="team_id"
            type="text"
            data-testid="team-id-input"
            value={teamId}
            onChange={(e) => {
              setTeamId(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            placeholder="e.g. W001, M002, D003…"
            spellCheck={false}
            className="flex-1 font-mono text-base uppercase tracking-wider h-11"
            autoFocus
            autoComplete="off"
            required
          />
          <Button
            type="submit"
            data-testid="team-lookup-button"
            className="h-11 px-6 font-semibold shrink-0"
          >
            <Search className="h-4 w-4 mr-1.5" aria-hidden="true" />
            <span>LOOK UP</span>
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
