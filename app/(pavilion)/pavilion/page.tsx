import { TeamLookupForm } from "@/components/pavilion/TeamLookupForm";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Building2, ClipboardList, CheckCircle2, AlertTriangle, ShieldCheck, Zap } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pavilion Operations — Scotland Yard Operations",
  description: "Pavilion Operator team progress inspection and stage release desk",
};

export default function PavilionPage() {
  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6 lg:py-8 space-y-6">
      {/* 1. Station Brand Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 flex items-center justify-center font-bold shadow-2xs">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Pavilion Central Desk
            </h1>
            <p className="text-xs text-muted-foreground font-medium">
              Stage verification, envelope releases, and final finish recording
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-md text-2xs font-mono font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30 uppercase">
            Active Central Hub
          </span>
        </div>
      </div>

      {/* 2. Team Lookup Card */}
      <Card className="shadow-xs border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-base font-bold">Fast Team Lookup</CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Enter team ID to inspect station completions, resolve remedial tasks, or authorize stage release.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TeamLookupForm />
        </CardContent>
      </Card>

      {/* 3. Operational Protocols & Rules Reference */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
        <div className="flex items-center gap-2 pb-2 border-b border-border/60">
          <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
            Pavilion Protocol & Verification Matrix
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Rule 1: Physical Verification */}
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <ShieldCheck className="h-4 w-4 text-blue-500 shrink-0" aria-hidden="true" />
              <span>1. 3-Member Physical Presence</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Verify all 3 registered team members are physically standing at the Pavilion desk before handing over stage envelopes or issuing cards.
            </p>
          </div>

          {/* Rule 2: Database Authority */}
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>2. Verified Digital Completion</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Both required stations in the stage must have database-confirmed completions before unlocking the release button.
            </p>
          </div>

          {/* Rule 3: Remedial Requirements */}
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>3. Remedial Task Resolution</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Teams with <strong className="text-amber-600 dark:text-amber-400">REMEDIAL PENDING</strong> must complete their remedial station before advancing to the next stage.
            </p>
          </div>

          {/* Rule 4: Stage 3 Final Finish */}
          <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-purple-500 shrink-0" aria-hidden="true" />
              <span>4. Official Finish Recording</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Upon completing Stage 3, inspect both stickers and click <strong className="text-purple-600 dark:text-purple-400">RECORD FINAL FINISH</strong> to lock the immutable server timestamp.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

