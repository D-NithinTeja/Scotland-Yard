"use client";

import { useMemo } from "react";
import type { DashboardCompletion, DashboardFailure } from "@/lib/admin/getDashboardStats";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface RecentActivityFeedProps {
  completions: DashboardCompletion[];
  failures: DashboardFailure[];
}

interface ActivityEvent {
  id: string;
  type: "COMPLETION" | "FAILURE";
  team_id: string;
  location_code: string;
  detail: string;
  timestamp: string;
  timestamp_ist: string;
}

export function RecentActivityFeed({ completions, failures }: RecentActivityFeedProps) {
  const events = useMemo(() => {
    const list: ActivityEvent[] = [];

    for (const c of completions) {
      list.push({
        id: `comp-${c.id}`,
        type: "COMPLETION",
        team_id: c.team_id,
        location_code: c.location_code,
        detail:
          c.completion_type === "REMEDIAL"
            ? "Remedial task completed"
            : "Normal location completed",
        timestamp: c.completed_at,
        timestamp_ist: c.completed_at_ist,
      });
    }

    for (const f of failures) {
      list.push({
        id: `fail-${f.id}`,
        type: "FAILURE",
        team_id: f.team_id,
        location_code: f.location_code,
        detail: `Attempt ${f.attempt_number} failed`,
        timestamp: f.created_at,
        timestamp_ist: f.created_at_ist,
      });
    }

    // Interleave and sort descending by timestamp
    return list.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [completions, failures]);

  return (
    <Card className="shadow-xs overflow-hidden flex flex-col h-full">
      <CardHeader className="p-5 border-b border-border flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Live Activity Feed</CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Interleaved completions and attempt failures across all stations.
          </CardDescription>
        </div>
        <span className="text-xs text-muted-foreground font-mono">
          Last {events.length} events
        </span>
      </CardHeader>

      {events.length === 0 ? (
        <div
          className="p-8 text-center text-muted-foreground text-sm flex-1 flex items-center justify-center"
          data-testid="activity-feed-empty"
        >
          No activity recorded yet today.
        </div>
      ) : (
        <div className="divide-y divide-border max-h-[380px] overflow-y-auto" data-testid="activity-feed-list">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="p-3 px-5 hover:bg-muted/40 transition-colors flex items-center justify-between gap-3 text-sm"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    ev.type === "COMPLETION" ? "bg-emerald-500" : "bg-destructive"
                  }`}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-foreground">
                      {ev.team_id}
                    </span>
                    <span className="text-2xs text-muted-foreground">at</span>
                    <span className="font-mono font-medium px-1.5 py-0.5 rounded bg-muted text-foreground text-xs border border-border">
                      {ev.location_code}
                    </span>
                    <Badge
                      variant={ev.type === "COMPLETION" ? "success" : "destructive"}
                      className="text-2xs py-0"
                    >
                      {ev.detail}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="font-mono text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                {ev.timestamp_ist}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
