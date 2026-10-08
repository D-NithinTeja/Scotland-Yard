"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { toIST } from "@/lib/utils/time";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Edit3, CheckCircle2, Clock, Phone, Mail } from "lucide-react";
import { getTeamDisplayName } from "@/lib/teams/teamName";

export interface TeamData {
  team_id: string;
  team_name?: string | null;
  captain_phone?: string | null;
  captain_email?: string | null;
  route: "WHITE" | "MILK" | "DARK";
  current_stage: number;
  finished_at?: string | null;
  participant_1_name: string;
  participant_1_roll?: string | null;
  participant_2_name: string;
  participant_2_roll?: string | null;
  participant_3_name: string;
  participant_3_roll?: string | null;
  created_at?: string;
}

interface TeamTableProps {
  initialTeams: TeamData[];
}

export function TeamTable({ initialTeams }: TeamTableProps) {
  const [routeFilter, setRouteFilter] = useState<"ALL" | "WHITE" | "MILK" | "DARK">("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const filteredTeams = useMemo(() => {
    return initialTeams.filter((team) => {
      // 1. Route filter
      if (routeFilter !== "ALL" && team.route !== routeFilter) {
        return false;
      }
      // 2. Search filter
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesId = team.team_id.toLowerCase().includes(query);
        const matchesName = getTeamDisplayName(team).toLowerCase().includes(query);
        const matchesPhone = Boolean(team.captain_phone && team.captain_phone.toLowerCase().includes(query));
        const matchesEmail = Boolean(team.captain_email && team.captain_email.toLowerCase().includes(query));
        const matchesP1 = team.participant_1_name.toLowerCase().includes(query) ||
          (team.participant_1_roll && team.participant_1_roll.toLowerCase().includes(query));
        const matchesP2 = team.participant_2_name.toLowerCase().includes(query) ||
          (team.participant_2_roll && team.participant_2_roll.toLowerCase().includes(query));
        const matchesP3 = team.participant_3_name.toLowerCase().includes(query) ||
          (team.participant_3_roll && team.participant_3_roll.toLowerCase().includes(query));

        return matchesId || matchesName || matchesPhone || matchesEmail || matchesP1 || matchesP2 || matchesP3;
      }
      return true;
    });
  }, [initialTeams, routeFilter, searchTerm]);

  const counts = useMemo(() => {
    return {
      all: initialTeams.length,
      white: initialTeams.filter((t) => t.route === "WHITE").length,
      milk: initialTeams.filter((t) => t.route === "MILK").length,
      dark: initialTeams.filter((t) => t.route === "DARK").length,
    };
  }, [initialTeams]);

  function getRouteBadge(route: string) {
    switch (route) {
      case "WHITE":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 font-mono">
            White Route
          </span>
        );
      case "MILK":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800 font-mono">
            Milk Route
          </span>
        );
      case "DARK":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-900 text-slate-100 border border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:border-slate-800 font-mono">
            Dark Route
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-muted text-muted-foreground border font-mono">
            {route}
          </span>
        );
    }
  }

  return (
    <Card className="shadow-xs overflow-hidden">
      {/* Table Controls */}
      <CardHeader className="border-b pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base font-semibold">
            Registered Teams ({filteredTeams.length} / {initialTeams.length})
          </CardTitle>
          <CardDescription className="text-xs mt-1">
            Overview of all teams, designated routes, and current stage progress.
          </CardDescription>
        </div>

        {/* Route Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-muted rounded-lg text-xs font-medium">
          <button
            type="button"
            onClick={() => setRouteFilter("ALL")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              routeFilter === "ALL"
                ? "bg-background text-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({counts.all})
          </button>
          <button
            type="button"
            onClick={() => setRouteFilter("WHITE")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              routeFilter === "WHITE"
                ? "bg-background text-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            White ({counts.white})
          </button>
          <button
            type="button"
            onClick={() => setRouteFilter("MILK")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              routeFilter === "MILK"
                ? "bg-background text-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Milk ({counts.milk})
          </button>
          <button
            type="button"
            onClick={() => setRouteFilter("DARK")}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              routeFilter === "DARK"
                ? "bg-background text-foreground font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Dark ({counts.dark})
          </button>
        </div>
      </CardHeader>

      <div className="p-4 sm:p-6 space-y-4">
        {/* Search Input Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by Team ID (e.g. W001) or Participant Name..."
            className="pl-9 h-10 text-sm"
          />
        </div>

        {filteredTeams.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm border border-dashed rounded-lg">
            {initialTeams.length === 0
              ? "No teams registered yet. Create a team or import via CSV."
              : "No teams match the selected filter criteria."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground font-medium text-xs border-b">
                <tr>
                  <th className="py-3 px-4">Team ID</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Current Stage</th>
                  <th className="py-3 px-4">Participants</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {filteredTeams.map((team) => (
                  <tr key={team.team_id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-semibold">
                      <div>{team.team_id}</div>
                      <div className="text-xs font-sans font-normal text-muted-foreground">
                        {getTeamDisplayName(team)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">{getRouteBadge(team.route)}</td>
                    <td className="py-3.5 px-4">
                      <Badge variant="secondary" className="font-mono text-xs">
                        Stage {team.current_stage}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 space-y-0.5">
                      <div className="text-xs font-medium">
                        1. {team.participant_1_name}
                        {team.participant_1_roll && (
                          <span className="text-muted-foreground ml-1">({team.participant_1_roll})</span>
                        )}
                      </div>
                      <div className="text-xs font-medium">
                        2. {team.participant_2_name}
                        {team.participant_2_roll && (
                          <span className="text-muted-foreground ml-1">({team.participant_2_roll})</span>
                        )}
                      </div>
                      <div className="text-xs font-medium">
                        3. {team.participant_3_name}
                        {team.participant_3_roll && (
                          <span className="text-muted-foreground ml-1">({team.participant_3_roll})</span>
                        )}
                      </div>
                      {(team.captain_phone || team.captain_email) && (
                        <div className="pt-1 flex flex-wrap gap-2 text-[11px] border-t border-border/40 mt-1">
                          {team.captain_phone && (
                            <a
                              href={`tel:${team.captain_phone}`}
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 hover:underline font-mono"
                              title="Call Captain"
                            >
                              <Phone className="h-3 w-3" />
                              {team.captain_phone}
                            </a>
                          )}
                          {team.captain_email && (
                            <a
                              href={`mailto:${team.captain_email}`}
                              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
                              title="Email Captain"
                            >
                              <Mail className="h-3 w-3" />
                              {team.captain_email}
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {team.finished_at ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          Finished ({toIST(team.finished_at)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          In Progress
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Button asChild variant="outline" size="sm" className="h-8 text-xs font-medium gap-1.5">
                        <Link href={`/admin/teams/${team.team_id}/edit`}>
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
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
