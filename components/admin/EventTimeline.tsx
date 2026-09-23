"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";

export interface TimelineEvent {
  id: string;
  actor_id: string;
  action: string;
  team_id?: string;
  location_code?: string | null;
  old_state?: any;
  new_state?: any;
  metadata?: any;
  created_at: string;
  created_at_ist: string;
}

interface EventTimelineProps {
  events: TimelineEvent[];
  teamId?: string;
}

export function EventTimeline({ events, teamId }: EventTimelineProps) {
  function getActionBadge(action: string) {
    if (action.includes("PASS") || action.includes("COMPLETION") || action.includes("COMPLETE")) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200"
          data-testid="badge-pass"
        >
          {action}
        </span>
      );
    }
    if (action.includes("FAIL")) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800 border border-red-200"
          data-testid="badge-fail"
        >
          {action}
        </span>
      );
    }
    if (action.includes("REMEDIAL")) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200"
          data-testid="badge-remedial"
        >
          {action}
        </span>
      );
    }
    if (action.includes("OVERRIDE")) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-900 border border-purple-200"
          data-testid="badge-override"
        >
          {action}
        </span>
      );
    }
    if (action.includes("STAGE") || action.includes("RELEASE")) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200"
          data-testid="badge-stage"
        >
          {action}
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-muted text-muted-foreground border"
        data-testid="badge-default"
      >
        {action}
      </span>
    );
  }

  return (
    <Card className="shadow-xs overflow-hidden">
      <CardHeader className="border-b pb-4 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base font-semibold">
            Audit Event History {teamId ? `— Team ${teamId}` : ""}
          </CardTitle>
          <CardDescription className="text-xs mt-1">
            Complete chronological record of all state transitions, attempts, and admin overrides.
          </CardDescription>
        </div>
        <Badge variant="secondary" className="font-mono text-xs font-medium">
          {events.length} Records
        </Badge>
      </CardHeader>

      {events.length === 0 ? (
        <div
          className="p-12 text-center text-muted-foreground text-sm border-dashed m-6 border rounded-lg"
          data-testid="timeline-empty"
        >
          No recorded audit events for this team yet.
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-6">
          <div className="relative border-l border-border ml-3 space-y-6">
            {events.map((ev, idx) => (
              <div key={ev.id || idx} className="relative pl-6">
                {/* Dot on line */}
                <div className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-background border-2 border-primary" />

                <div className="bg-card border rounded-lg p-3.5 space-y-2 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {getActionBadge(ev.action)}
                      {ev.location_code && (
                        <Badge variant="outline" className="font-mono text-xs font-medium">
                          Station {ev.location_code}
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {ev.created_at_ist}
                    </span>
                  </div>

                  {/* Metadata Reason */}
                  {ev.metadata?.reason && (
                    <div className="text-xs bg-purple-50/70 border border-purple-200/60 p-2.5 rounded-md text-purple-900">
                      <strong className="text-purple-950">Override Reason: </strong>
                      <span>{ev.metadata.reason}</span>
                    </div>
                  )}

                  {/* Old State / New State Diff */}
                  {(ev.old_state || ev.new_state) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                      {ev.old_state && (
                        <div className="bg-red-50/60 border border-red-200/60 p-2 rounded-md text-red-900">
                          <span className="font-semibold text-[11px] uppercase tracking-wider block text-red-700 mb-0.5">
                            Before:
                          </span>
                          <pre className="font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(ev.old_state, null, 1)}
                          </pre>
                        </div>
                      )}
                      {ev.new_state && (
                        <div className="bg-emerald-50/60 border border-emerald-200/60 p-2 rounded-md text-emerald-900">
                          <span className="font-semibold text-[11px] uppercase tracking-wider block text-emerald-700 mb-0.5">
                            After:
                          </span>
                          <pre className="font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(ev.new_state, null, 1)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actor details */}
                  <div className="text-[11px] text-muted-foreground font-mono pt-1">
                    Actor: {ev.actor_id}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
