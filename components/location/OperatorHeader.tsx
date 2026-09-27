"use client";

import { Shield, LogOut, MapPin } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";

export interface OperatorHeaderProps {
  stationCode: string | null;
  stationName: string | null;
  operatorRole?: string;
  operatorEmail?: string;
}

export function OperatorHeader({
  stationCode,
  stationName,
  operatorRole = "Location Operator",
}: OperatorHeaderProps) {
  return (
    <header className="sticky top-0 z-30 w-full bg-[#0B132B] text-white border-b border-[#1E293B] shadow-xs">
      <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        {/* Event Branding */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-black tracking-wider uppercase leading-none block text-slate-100">
              Scotland Yard
            </span>
            <span className="text-2xs text-slate-400 font-medium tracking-wide leading-none block mt-0.5">
              Operations · Station {stationCode || "Portal"}
            </span>
          </div>
        </div>

        {/* Station Badge & Sign Out */}
        <div className="flex items-center gap-2 shrink-0">
          {stationCode && (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1C2541] border border-[#3A506B]/50 text-slate-200">
              <MapPin className="h-3 w-3 text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-bold">{stationCode}</span>
            </div>
          )}

          <form action={logout}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-2xs text-slate-300 hover:text-white hover:bg-white/10 rounded-md cursor-pointer transition-colors"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5 sm:mr-1" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
