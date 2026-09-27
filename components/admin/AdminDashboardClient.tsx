"use client";

import { RefreshCw, LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { useDashboardRealtime } from "@/lib/realtime/useDashboardRealtime";
import { DashboardMetrics } from "@/components/admin/DashboardMetrics";
import { FinishOrderTable } from "@/components/admin/FinishOrderTable";
import { RecentActivityFeed } from "@/components/admin/RecentActivityFeed";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { DashboardStats } from "@/lib/admin/getDashboardStats";
import { cn } from "@/lib/utils";

interface AdminDashboardClientProps {
  initialStats: DashboardStats;
}

export function AdminDashboardClient({ initialStats }: AdminDashboardClientProps) {
  const { stats, isLive, lastUpdated, refresh, isRefreshing, error } =
    useDashboardRealtime(initialStats);

  return (
    <div className="space-y-6">
      {/* Header Bar with Live Indicator & Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-border gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Event Command Center
            </h1>
            <Badge
              variant={isLive ? "success" : "outline"}
              data-testid="realtime-status-badge"
              className="gap-1.5"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isLive ? "bg-emerald-500 animate-pulse motion-reduce:animate-none" : "bg-muted-foreground"
                )}
              />
              <span>{isLive ? "Live Realtime" : "On-Demand Mode"}</span>
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
            <span>Authoritative state machine across all 6 stations and 3 routes.</span>
            <span aria-hidden="true">•</span>
            <span className="font-medium text-foreground tabular-nums" data-testid="last-updated-text">
              Last updated: {lastUpdated}
            </span>
          </p>
        </div>

        {/* Action Controls: Refresh & Sign Out */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            type="button"
            aria-label="Refresh dashboard metrics"
            onClick={() => refresh()}
            disabled={isRefreshing}
            data-testid="refresh-dashboard-btn"
            size="sm"
            className="text-xs font-semibold cursor-pointer"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5 mr-1.5", isRefreshing && "animate-spin motion-reduce:animate-none")}
              aria-hidden="true"
            />
            <span>{isRefreshing ? "Refreshing..." : "Refresh Live Data"}</span>
          </Button>

          <form action={logout}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5 text-slate-700 dark:text-slate-200 border-border hover:bg-muted/80 cursor-pointer shadow-2xs"
            >
              <LogOut className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </form>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between text-xs">
            <span>Error loading live updates: {error}</span>
            <button
              type="button"
              onClick={() => refresh()}
              className="underline font-semibold ml-2 cursor-pointer"
            >
              Retry
            </button>
          </AlertDescription>
        </Alert>
      )}

      {/* Metric Cards Section */}
      <section>
        <DashboardMetrics stats={stats} />
      </section>

      {/* Split Grid: Leaderboard (Finish Order) & Live Activity Feed */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <FinishOrderTable finishOrder={stats.finish_order} />
        </div>
        <div>
          <RecentActivityFeed
            completions={stats.recent_completions}
            failures={stats.recent_failures}
          />
        </div>
      </section>
    </div>
  );
}
