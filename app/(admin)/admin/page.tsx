import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  BarChart3, 
  Users, 
  UserCheck, 
  AlertTriangle, 
  Sliders, 
  ShieldCheck,
  ArrowRight
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin Workspaces — Scotland Yard Operations",
  description: "Central command center for event operations, teams, and staff provisioning",
};

export default function AdminPage() {
  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center justify-center font-bold shadow-2xs">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Super Admin Control Center
            </h1>
            <p className="text-xs text-muted-foreground font-medium">
              Realtime telemetry, state machine overrides, team rosters, and staff accounts
            </p>
          </div>
        </div>

        <Badge variant="secondary" className="text-2xs font-mono font-bold uppercase tracking-wider self-start sm:self-auto">
          Role: Super Admin
        </Badge>
      </div>

      {/* 2. Workspace Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Live Operations */}
        <Link
          href="/admin/dashboard"
          className="group flex items-start gap-3.5 p-5 rounded-2xl border border-border bg-card hover:bg-muted/40 transition-all hover:shadow-xs cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-foreground group-hover:text-primary flex items-center justify-between">
              <span>Live Operations Dashboard</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Real-time progression metrics, finish order leaderboard, and live attempt stream.
            </p>
          </div>
        </Link>

        {/* Manage Teams */}
        <Link
          href="/admin/teams"
          className="group flex items-start gap-3.5 p-5 rounded-2xl border border-border bg-card hover:bg-muted/40 transition-all hover:shadow-xs cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-700 dark:text-slate-300 shrink-0">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-foreground group-hover:text-primary flex items-center justify-between">
              <span>Manage Teams &amp; CSV Import</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Register teams, bulk import rosters, and inspect route assignments.
            </p>
          </div>
        </Link>

        {/* Provision Staff */}
        <Link
          href="/admin/users"
          className="group flex items-start gap-3.5 p-5 rounded-2xl border border-border bg-card hover:bg-muted/40 transition-all hover:shadow-xs cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-foreground group-hover:text-primary flex items-center justify-between">
              <span>Manage Staff &amp; Volunteers</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Provision location operators and pavilion staff with scoped station access.
            </p>
          </div>
        </Link>

        {/* Anomaly Detection */}
        <Link
          href="/admin/anomalies"
          className="group flex items-start gap-3.5 p-5 rounded-2xl border border-border bg-card hover:bg-muted/40 transition-all hover:shadow-xs cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-foreground group-hover:text-primary flex items-center justify-between">
              <span>Operational Anomaly Flags</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Automated event rule anomaly detection and manual review logs.
            </p>
          </div>
        </Link>

        {/* Administrative State Overrides */}
        <Link
          href="/admin/overrides"
          className="group flex items-start gap-3.5 p-5 rounded-2xl border border-border bg-card hover:bg-muted/40 transition-all hover:shadow-xs cursor-pointer md:col-span-2"
        >
          <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 shrink-0">
            <Sliders className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-foreground group-hover:text-primary flex items-center justify-between">
              <span>Administrative State Overrides</span>
              <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Compensate for station issues or rectify volunteer errors with mandatory justification audits.
            </p>
          </div>
        </Link>
      </div>
    </div>
  );
}

