"use client";

import { useState } from "react";
import { Shield, LogOut, MapPin, ChevronDown, RefreshCw } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { StationSwitcherModal } from "./StationSwitcherModal";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export interface OperatorHeaderProps {
  stationCode: LocationCode | null;
  stationName: string | null;
  operatorRole?: string;
  operatorEmail?: string;
  onStationSwitched?: (newStation: LocationCode) => void;
}

export function OperatorHeader({
  stationCode,
  stationName,
  operatorRole = "Location Operator",
  onStationSwitched,
}: OperatorHeaderProps) {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  const cleanCode = stationCode
    ? (stationCode.trim().toUpperCase() as LocationCode)
    : null;
  const resolvedName = cleanCode
    ? LOCATION_NAMES[cleanCode] || stationName || cleanCode
    : "No Station";

  return (
    <>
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
              <span className="text-2xs text-slate-400 font-medium tracking-wide leading-none block mt-0.5 truncate">
                {operatorRole}
              </span>
            </div>
          </div>

          {/* Station Badge with Switcher Trigger & Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsSwitcherOpen(true)}
              aria-label="Switch station"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1C2541] hover:bg-[#253256] border border-[#3A506B]/60 text-slate-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <MapPin className="h-3.5 w-3.5 text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-mono text-xs font-bold">{cleanCode || "Set Station"}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
            </button>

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

      {/* Station Switcher Bottom Drawer */}
      <StationSwitcherModal
        isOpen={isSwitcherOpen}
        onClose={() => setIsSwitcherOpen(false)}
        currentStation={cleanCode}
        onStationSwitched={onStationSwitched}
      />
    </>
  );
}
