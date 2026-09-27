/**
 * Health check page — Server Component.
 *
 * Verifies Supabase connectivity without requiring any database tables.
 * Uses auth.getSession() which works on any Supabase project out of the box.
 *
 * TASK-001 acceptance criterion:
 *   "Server Component successfully connects to Supabase"
 */
import Link from "next/link";
import { CheckCircle2, AlertTriangle, XCircle, LogOut, ArrowRight, Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Always fetch fresh — this page must not be statically cached
export const dynamic = "force-dynamic";

type Status = "ok" | "warn" | "error";

export default async function HomePage() {
  const supabaseConfigured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let dbStatus: Status = "warn";
  let dbDetail =
    "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local";

  let currentUser = null;
  let userProfile = null;

  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      currentUser = user;

      if (user) {
        const { data: profile } = await supabase
          .from("user_profiles")
          .select("role, assigned_station")
          .eq("id", user.id)
          .maybeSingle();
        userProfile = profile;
      }

      // auth.getSession() confirms the Supabase URL and anon key are valid.
      const { error } = await supabase.auth.getSession();
      if (error) {
        dbStatus = "error";
        dbDetail = error.message;
      } else {
        dbStatus = "ok";
        dbDetail = "Authentication service reachable — Supabase connected";
      }
    } catch (err) {
      dbStatus = "error";
      dbDetail = err instanceof Error ? err.message : "Unknown error";
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4 sm:p-6 text-foreground">
      <Card className="w-full max-w-lg shadow-sm border-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-primary">
              <Activity className="h-5 w-5" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Operations Status
              </span>
            </div>
            <Badge variant="outline" className="font-mono text-2xs">
              TASK-001
            </Badge>
          </div>
          <CardTitle className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
            Scotland Yard — Operations
          </CardTitle>
          <CardDescription className="text-xs">
            System diagnostics and operational routing hub
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Active Session Display */}
          {currentUser && (
            <div className="p-4 rounded-lg bg-muted/60 border border-border space-y-3">
              <div>
                <span className="text-2xs font-semibold uppercase tracking-wider text-primary block">
                  Active Session
                </span>
                <p className="font-medium text-sm text-foreground truncate mt-0.5">
                  {currentUser.email}
                </p>
                <p className="text-2xs text-muted-foreground font-mono truncate">
                  UUID: {currentUser.id}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Role:</span>
                  <Badge variant="secondary" className="font-mono text-2xs font-bold uppercase">
                    {userProfile?.role || "NO ROLE ASSIGNED IN user_profiles"}
                  </Badge>
                  {userProfile?.assigned_station && (
                    <span className="text-xs text-muted-foreground">
                      · Station: <strong className="text-foreground">{userProfile.assigned_station}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                {userProfile?.role === "super_admin" && (
                  <Link
                    href="/admin/dashboard"
                    className={cn(buttonVariants({ variant: "default", size: "sm" }), "flex-1 text-xs justify-center")}
                  >
                    Go to Admin Dashboard <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
                  </Link>
                )}
                {userProfile?.role === "pavilion_operator" && (
                  <Link
                    href="/pavilion"
                    className={cn(buttonVariants({ variant: "default", size: "sm" }), "flex-1 text-xs justify-center")}
                  >
                    Go to Pavilion Terminal <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
                  </Link>
                )}
                {userProfile?.role === "location_operator" && (
                  <Link
                    href="/location"
                    className={cn(buttonVariants({ variant: "default", size: "sm" }), "flex-1 text-xs justify-center")}
                  >
                    Go to Station Terminal <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
                  </Link>
                )}
                <a
                  href="/login?logout=true"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs justify-center")}
                >
                  <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Sign out
                </a>
              </div>
            </div>
          )}

          {!currentUser && (
            <div>
              <Link
                href="/login"
                className={cn(buttonVariants({ variant: "default", size: "default" }), "w-full justify-center text-sm font-semibold")}
              >
                Sign In to Staff Portal <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* System Health Diagnostics */}
          <div className="space-y-2 pt-1">
            <HealthRow
              label="Next.js (App Router)"
              status="ok"
              detail="Server Component rendered successfully"
            />
            <HealthRow
              label="Supabase env vars"
              status={supabaseConfigured ? "ok" : "warn"}
              detail={
                supabaseConfigured
                  ? "NEXT_PUBLIC_SUPABASE_URL and ANON_KEY present"
                  : "Copy .env.example → .env.local and fill in credentials"
              }
            />
            <HealthRow
              label="Supabase connection"
              status={supabaseConfigured ? dbStatus : "warn"}
              detail={
                supabaseConfigured ? dbDetail : "Configure env vars above first"
              }
            />
          </div>
        </CardContent>

        <CardFooter className="pt-2 border-t border-border flex items-center justify-between text-2xs text-muted-foreground font-mono">
          <span>Service-role key:</span>
          <span className="font-medium text-foreground">
            {process.env.SUPABASE_SERVICE_ROLE_KEY
              ? "present (server-side only)"
              : "not set"}
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}

function HealthRow({
  label,
  status,
  detail,
}: {
  label: string;
  status: Status;
  detail: string;
}) {
  const statusStyles: Record<Status, string> = {
    ok: "bg-emerald-500/10 border-emerald-500/20 text-emerald-900 dark:text-emerald-300",
    warn: "bg-amber-500/10 border-amber-500/20 text-amber-900 dark:text-amber-300",
    error: "bg-destructive/10 border-destructive/20 text-destructive",
  };

  const StatusIcon = {
    ok: CheckCircle2,
    warn: AlertTriangle,
    error: XCircle,
  }[status];

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-xs transition-colors",
        statusStyles[status]
      )}
    >
      <StatusIcon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div>
        <p className="font-semibold text-xs leading-none">{label}</p>
        <p className="text-2xs opacity-80 mt-1">{detail}</p>
      </div>
    </div>
  );
}
