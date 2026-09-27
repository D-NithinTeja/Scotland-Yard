"use client";

import { useState } from "react";
import { BookOpen, X, CheckSquare, ShieldAlert, Users, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface OperatorRulesDrawerProps {
  isOpen?: boolean;
  onClose?: () => void;
  showTrigger?: boolean;
}

export function OperatorRulesDrawer({
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
  showTrigger = true,
}: OperatorRulesDrawerProps = {}) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);

  const isControlled = typeof controlledIsOpen === "boolean";
  const open = isControlled ? controlledIsOpen : internalIsOpen;

  const handleClose = () => {
    if (isControlled) {
      controlledOnClose?.();
    } else {
      setInternalIsOpen(false);
    }
  };

  const handleOpen = () => {
    if (!isControlled) {
      setInternalIsOpen(true);
    }
  };

  return (
    <>
      {/* Quick Action Rules Trigger Button */}
      {showTrigger && (
        <nav aria-label="Rules and quick actions" className="w-full flex items-center justify-center py-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpen}
            className="h-10 px-4 text-xs font-semibold rounded-xl border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-pointer flex items-center gap-2 shadow-2xs"
          >
            <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Station Protocol &amp; Rules</span>
          </Button>
        </nav>
      )}

      {/* Rules Modal / Sheet */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-dialog-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in-0 duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="w-full max-w-md bg-card border-t sm:border border-border rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-200">
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/30">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 id="rules-dialog-title" className="text-sm font-bold text-foreground uppercase tracking-wide">
                  Station Operator Rules
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
                aria-label="Close rules"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Rules Content */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary font-bold font-mono text-2xs">
                  1
                </span>
                <div>
                  <p className="font-semibold text-foreground">Route Card Check</p>
                  <p className="text-muted-foreground mt-0.5 leading-relaxed">
                    Ask for and inspect the team's physical route card to confirm their designated path and sequence.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary font-bold font-mono text-2xs">
                  2
                </span>
                <div>
                  <p className="font-semibold text-foreground">Verify 3 Members Present</p>
                  <p className="text-muted-foreground mt-0.5 leading-relaxed">
                    All 3 registered team members must be physically present at the station before starting the challenge.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary font-bold font-mono text-2xs">
                  3
                </span>
                <div>
                  <p className="font-semibold text-foreground">Digital Authorization</p>
                  <p className="text-muted-foreground mt-0.5 leading-relaxed">
                    Enter the Team ID. The system checks stage eligibility and active status in real time.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary font-bold font-mono text-2xs">
                  4
                </span>
                <div>
                  <p className="font-semibold text-foreground">Single-Action Assessment</p>
                  <p className="text-muted-foreground mt-0.5 leading-relaxed">
                    Evaluate team challenge performance and record either PASS or FAIL. Decisions are permanently committed with official server timestamps.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary font-bold font-mono text-2xs">
                  5
                </span>
                <div>
                  <p className="font-semibold text-foreground">Attempt Limit</p>
                  <p className="text-muted-foreground mt-0.5 leading-relaxed">
                    Each team is permitted a maximum of 3 attempts per station visit before triggering remedial routing.
                  </p>
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-border bg-muted/20">
              <Button
                type="button"
                onClick={handleClose}
                className="w-full h-11 text-xs font-bold tracking-wide rounded-lg cursor-pointer"
              >
                Close Rules
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
