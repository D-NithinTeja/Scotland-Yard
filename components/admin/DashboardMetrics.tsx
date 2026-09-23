"use client";

import Link from "next/link";
import { Users, Route, Flag, AlertTriangle, AlertCircle, CreditCard } from "lucide-react";
import type { DashboardStats } from "@/lib/admin/getDashboardStats";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface DashboardMetricsProps {
  stats: DashboardStats;
}

export function DashboardMetrics({ stats }: DashboardMetricsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {/* 1. Total Registered Teams */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Total Teams
            </span>
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-foreground tabular-nums tracking-tight" data-testid="metric-total-teams">
              {stats.total_teams}
            </span>
            <span className="text-xs text-muted-foreground">Registered</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Active in Field:</span>
            <span className="font-semibold text-foreground tabular-nums">
              {stats.total_teams - stats.finished_count}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 2. Route Breakdown */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <Route className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              By Designated Route
            </span>
            <span className="text-2xs font-mono text-muted-foreground">RULE-002</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="p-2 rounded-lg bg-muted/60 border border-border text-center">
              <span className="block text-2xs font-semibold text-muted-foreground uppercase">White</span>
              <span className="text-lg font-bold text-foreground tabular-nums" data-testid="metric-route-white">
                {stats.by_route.WHITE}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-center">
              <span className="block text-2xs font-semibold text-amber-900 dark:text-amber-300 uppercase">Milk</span>
              <span className="text-lg font-bold text-amber-950 dark:text-amber-200 tabular-nums" data-testid="metric-route-milk">
                {stats.by_route.MILK}
              </span>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-center text-white">
              <span className="block text-2xs font-semibold text-slate-300 uppercase">Dark</span>
              <span className="text-lg font-bold text-white tabular-nums" data-testid="metric-route-dark">
                {stats.by_route.DARK}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Balance:</span>
            <span className="font-medium text-foreground">~40 teams/route</span>
          </div>
        </CardContent>
      </Card>

      {/* 3. Stage Progression */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <Flag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Stage Progression
            </span>
            <span className="text-2xs font-mono text-muted-foreground">3 Stages</span>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
            <div className="p-1.5 rounded-md bg-muted/60 border border-border">
              <span className="block text-2xs text-muted-foreground">Stg 1</span>
              <span className="text-base font-bold text-foreground tabular-nums" data-testid="metric-stage-1">
                {stats.by_stage.stage_1}
              </span>
            </div>
            <div className="p-1.5 rounded-md bg-muted/60 border border-border">
              <span className="block text-2xs text-muted-foreground">Stg 2</span>
              <span className="text-base font-bold text-foreground tabular-nums" data-testid="metric-stage-2">
                {stats.by_stage.stage_2}
              </span>
            </div>
            <div className="p-1.5 rounded-md bg-muted/60 border border-border">
              <span className="block text-2xs text-muted-foreground">Stg 3</span>
              <span className="text-base font-bold text-foreground tabular-nums" data-testid="metric-stage-3">
                {stats.by_stage.stage_3}
              </span>
            </div>
            <div className="p-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20">
              <span className="block text-2xs font-semibold text-emerald-800 dark:text-emerald-300">Done</span>
              <span className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums" data-testid="metric-stage-finished">
                {stats.by_stage.finished}
              </span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Official Finishers:</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{stats.finished_count}</span>
          </div>
        </CardContent>
      </Card>

      {/* 4. Remedials Pending */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              Pending Remedials
            </span>
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                stats.remedial_count > 0 ? "bg-amber-500 animate-pulse motion-reduce:animate-none" : "bg-muted-foreground/30"
              }`}
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span
              className={`text-3xl font-bold tabular-nums tracking-tight ${
                stats.remedial_count > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"
              }`}
              data-testid="metric-remedial-count"
            >
              {stats.remedial_count}
            </span>
            <span className="text-xs text-muted-foreground">Teams in Remedial</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Status:</span>
            <span className="font-medium text-foreground">
              {stats.remedial_count === 0 ? "All queues normal" : "Stage 2/3 active"}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 5. Unresolved Anomalies */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
              Unresolved Anomalies
            </span>
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                stats.unresolved_anomalies > 0 ? "bg-destructive animate-pulse motion-reduce:animate-none" : "bg-emerald-500"
              }`}
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span
              className={`text-3xl font-bold tabular-nums tracking-tight ${
                stats.unresolved_anomalies > 0 ? "text-destructive" : "text-foreground"
              }`}
              data-testid="metric-anomalies-count"
            >
              {stats.unresolved_anomalies}
            </span>
            <span className="text-xs text-muted-foreground">Flagged Issues</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Review:</span>
            <Link
              href="/admin/anomalies"
              className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
            >
              View Flagged List →
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 6. Card Replacements */}
      <Card className="shadow-xs">
        <CardContent className="p-5 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Card Replacements
            </span>
            <span className="text-2xs font-mono text-muted-foreground">Pavilion</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-foreground tabular-nums tracking-tight" data-testid="metric-cards-count">
              {stats.card_replacements_count}
            </span>
            <span className="text-xs text-muted-foreground">Reissued Cards</span>
          </div>
          <div className="mt-3 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>Audited:</span>
            <span className="font-medium text-foreground">100% replacement logs</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
