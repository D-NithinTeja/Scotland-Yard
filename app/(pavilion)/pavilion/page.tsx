import { logout } from "@/app/(auth)/login/actions";
import { TeamLookupForm } from "@/components/pavilion/TeamLookupForm";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, LogOut, ClipboardList } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pavilion Operations — Scotland Yard Operations",
  description: "Pavilion Operator team progress inspection and stage release desk",
};

export default function PavilionPage() {
  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Pavilion Central Station
              </h1>
              <p className="text-xs font-semibold text-primary mt-0.5">
                Role: Pavilion Operator · Central Operations Desk
              </p>
            </div>
          </div>
          <form action={logout}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="text-xs"
            >
              <LogOut className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              Sign out
            </Button>
          </form>
        </div>

        {/* Team Lookup Card */}
        <Card className="shadow-xs">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-bold">Team Lookup</CardTitle>
            <CardDescription className="text-xs">
              Look up any team by Team ID to inspect location completion progress, remedial tasks, or release the next stage.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TeamLookupForm />
          </CardContent>
        </Card>

        {/* Operational Checklist / Guidance */}
        <div className="rounded-xl border border-border bg-muted/40 p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-1.5">
            <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
            Pavilion Operator Protocol & Verification Rules
          </h3>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li className="flex items-start gap-2">
              <span className="font-bold text-foreground shrink-0">1.</span>
              <span>
                <strong className="text-foreground">Identity Check:</strong> Verify all 3 team members are physically present at the Pavilion before releasing stage clues or issuing replacement cards.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-foreground shrink-0">2.</span>
              <span>
                <strong className="text-foreground">Digital Verification:</strong> Both stations in the current stage must show <strong className="text-foreground">COMPLETE ✓</strong> in the system before releasing the next stage envelope.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-foreground shrink-0">3.</span>
              <span>
                <strong className="text-foreground">Remedial Resolution:</strong> Teams with a <strong className="text-amber-600 dark:text-amber-400">REMEDIAL PENDING ⚠</strong> badge must complete their assigned remedial station first.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-foreground shrink-0">4.</span>
              <span>
                <strong className="text-foreground">Final Finish:</strong> Teams completing Stage 3 must have their official finish timestamp recorded upon returning to the Pavilion.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </main>
  );
}
