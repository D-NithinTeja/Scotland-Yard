"use client";

import Link from "next/link";
import { Trophy, ArrowRight } from "lucide-react";
import type { DashboardTeamFinish } from "@/lib/admin/getDashboardStats";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface FinishOrderTableProps {
  finishOrder: DashboardTeamFinish[];
}

export function FinishOrderTable({ finishOrder }: FinishOrderTableProps) {
  function getRouteBadge(route: string) {
    switch (route) {
      case "WHITE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200 dark:bg-slate-800 dark:text-slate-200">
            White
          </span>
        );
      case "MILK":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-300">
            Milk
          </span>
        );
      case "DARK":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-neutral-900 text-neutral-100 border border-neutral-700">
            Dark
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-muted text-foreground">
            {route}
          </span>
        );
    }
  }

  function getRankBadge(rank: number) {
    if (rank === 1) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400 text-amber-950 font-bold text-xs shadow-xs">
          1
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 text-slate-900 font-bold text-xs shadow-xs">
          2
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-600/30 text-amber-900 dark:text-amber-300 font-bold text-xs">
          3
        </span>
      );
    }
    return <span className="font-mono font-medium text-muted-foreground text-xs pl-1">#{rank}</span>;
  }

  return (
    <Card className="shadow-xs overflow-hidden flex flex-col h-full">
      <CardHeader className="p-5 border-b border-border flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base font-bold text-foreground">
            Official Finish Order Leaderboard
          </CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Ranked by server-verified Stage 3 completion timestamp (earliest first).
          </CardDescription>
        </div>
        <Badge variant="success" className="font-semibold text-xs">
          {finishOrder.length} Finished
        </Badge>
      </CardHeader>

      {finishOrder.length === 0 ? (
        <div
          className="p-8 text-center text-muted-foreground text-sm flex-1 flex items-center justify-center"
          data-testid="finish-order-empty"
        >
          No teams have crossed the official finish line yet.
        </div>
      ) : (
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm" data-testid="finish-order-table">
            <thead className="bg-muted/50 text-muted-foreground font-semibold border-b border-border text-xs">
              <tr>
                <th className="py-2.5 px-4 w-16">Rank</th>
                <th className="py-2.5 px-4">Team ID</th>
                <th className="py-2.5 px-4">Route</th>
                <th className="py-2.5 px-4">Official Time (IST)</th>
                <th className="py-2.5 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {finishOrder.map((team) => (
                <tr key={team.team_id} className="hover:bg-muted/40 transition-colors">
                  <td className="py-3 px-4">{getRankBadge(team.rank)}</td>
                  <td className="py-3 px-4 font-mono font-bold text-foreground">
                    <div>{team.team_id}</div>
                    {team.team_name && (
                      <div className="text-xs font-sans font-normal text-muted-foreground truncate max-w-[180px]">
                        {team.team_name}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">{getRouteBadge(team.route)}</td>
                  <td className="py-3 px-4 font-mono text-xs text-foreground font-medium tabular-nums">
                    {team.finished_at_ist}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      href={`/pavilion/team/${team.team_id}`}
                      className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      Audit <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
