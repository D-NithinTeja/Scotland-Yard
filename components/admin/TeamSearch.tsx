"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import type { TeamData } from "@/components/admin/TeamTable";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, History, Settings } from "lucide-react";

interface TeamSearchProps {
  initialTeams: TeamData[];
}

export function TeamSearch({ initialTeams }: TeamSearchProps) {
  const [query, setQuery] = useState("");

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialTeams;

    return initialTeams.filter((team) => {
      const matchId = team.team_id.toLowerCase().includes(q);
      const matchP1 =
        team.participant_1_name?.toLowerCase().includes(q) ||
        team.participant_1_roll?.toLowerCase().includes(q);
      const matchP2 =
        team.participant_2_name?.toLowerCase().includes(q) ||
        team.participant_2_roll?.toLowerCase().includes(q);
      const matchP3 =
        team.participant_3_name?.toLowerCase().includes(q) ||
        team.participant_3_roll?.toLowerCase().includes(q);

      return matchId || matchP1 || matchP2 || matchP3;
    });
  }, [initialTeams, query]);

  return (
    <Card className="shadow-xs overflow-hidden">
      <CardHeader className="border-b pb-4">
        <CardTitle className="text-base font-semibold">Search Teams &amp; Event History</CardTitle>
        <CardDescription className="text-xs mt-1">
          Look up any team to view their chronological audit trail, state transitions, and game attempt records.
        </CardDescription>

        <div className="mt-3 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="team-search-input"
            placeholder="Search by Team ID (e.g. W001, M015) or participant name..."
            className="pl-9 h-10 text-sm"
          />
        </div>
      </CardHeader>

      <div className="p-4 sm:p-6">
        {searchResults.length === 0 ? (
          <div
            className="py-12 text-center text-muted-foreground text-sm border border-dashed rounded-lg"
            data-testid="search-empty-state"
          >
            No teams found matching &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm" data-testid="search-results-table">
              <thead className="bg-muted/50 text-muted-foreground font-medium border-b text-xs">
                <tr>
                  <th className="py-3 px-4">Team ID</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Current Stage</th>
                  <th className="py-3 px-4">Participants</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {searchResults.map((team) => (
                  <tr key={team.team_id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold">
                      {team.team_id}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                          team.route === "WHITE"
                            ? "bg-slate-100 text-slate-800 border border-slate-200"
                            : team.route === "MILK"
                            ? "bg-amber-100 text-amber-800 border border-amber-200"
                            : "bg-neutral-800 text-neutral-100"
                        }`}
                      >
                        {team.route}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="secondary" className="font-mono text-xs">
                        Stage {team.current_stage}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted-foreground space-y-0.5">
                      <div className="text-foreground">1. {team.participant_1_name}</div>
                      <div className="text-foreground">2. {team.participant_2_name}</div>
                      <div className="text-foreground">3. {team.participant_3_name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                      <Button asChild size="sm" className="h-7 text-xs font-medium gap-1 px-2.5">
                        <Link
                          href={`/admin/teams/${team.team_id}/history`}
                          data-testid={`history-link-${team.team_id}`}
                        >
                          <History className="h-3 w-3" />
                          View Timeline →
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="sm" className="h-7 text-xs font-medium gap-1 px-2.5">
                        <Link href={`/admin/overrides?team_id=${team.team_id}`}>
                          <Settings className="h-3 w-3" />
                          Override
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
