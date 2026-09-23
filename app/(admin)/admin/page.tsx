import Link from "next/link";
import { logout } from "@/app/(auth)/login/actions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Activity, 
  Users, 
  UserCheck, 
  AlertTriangle, 
  Sliders, 
  LogOut, 
  ShieldCheck,
  ArrowRight
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin Dashboard — Scotland Yard Operations",
};

export default function AdminPage() {
  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card className="shadow-xs overflow-hidden">
          <CardHeader className="border-b pb-6 flex flex-row items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <CardTitle className="text-xl font-bold">Super Admin Dashboard</CardTitle>
                <Badge variant="secondary" className="text-xs font-mono">
                  Super Admin
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Central control center for Scotland Yard event operations, teams, and staff provisioning.
              </CardDescription>
            </div>
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm" className="gap-1.5 text-xs">
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </form>
          </CardHeader>

          <CardContent className="pt-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Core Operations &amp; Management
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Link
                href="/admin/dashboard"
                className="group flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/40 transition-colors"
              >
                <div className="p-2 rounded-md bg-blue-50 border border-blue-200 text-blue-700">
                  <Activity className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold group-hover:text-primary flex items-center justify-between">
                    <span>Live Operations Dashboard</span>
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Real-time metrics, finish order leaderboard, and live activity stream.
                  </p>
                </div>
              </Link>

              <Link
                href="/admin/teams"
                className="group flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/40 transition-colors"
              >
                <div className="p-2 rounded-md bg-slate-100 border border-slate-200 text-slate-700">
                  <Users className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold group-hover:text-primary flex items-center justify-between">
                    <span>Manage Teams &amp; CSV Import</span>
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Register teams, bulk import rosters, and inspect route assignments.
                  </p>
                </div>
              </Link>

              <Link
                href="/admin/users"
                className="group flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/40 transition-colors"
              >
                <div className="p-2 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold group-hover:text-primary flex items-center justify-between">
                    <span>Manage Staff &amp; Volunteers</span>
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Provision location operators and pavilion staff with scoped station access.
                  </p>
                </div>
              </Link>

              <Link
                href="/admin/anomalies"
                className="group flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/40 transition-colors"
              >
                <div className="p-2 rounded-md bg-amber-50 border border-amber-200 text-amber-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold group-hover:text-primary flex items-center justify-between">
                    <span>Operational Anomaly Flags</span>
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Automated event rule anomaly detection and manual review logs.
                  </p>
                </div>
              </Link>

              <Link
                href="/admin/overrides"
                className="group flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/40 transition-colors md:col-span-2"
              >
                <div className="p-2 rounded-md bg-purple-50 border border-purple-200 text-purple-700">
                  <Sliders className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold group-hover:text-primary flex items-center justify-between">
                    <span>Administrative State Overrides</span>
                    <ArrowRight className="h-4 w-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Compensate for station issues or rectify volunteer errors with mandatory justification audits.
                  </p>
                </div>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
