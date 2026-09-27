"use client";

import { useState, useCallback } from "react";
import { AppSidebar } from "./AppSidebar";
import { MobileMenuDrawer } from "./MobileMenuDrawer";
import { OperatorRulesDrawer } from "@/components/location/OperatorRulesDrawer";
import { Shield, Menu, LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Badge } from "@/components/ui/badge";
import type { LocationCode } from "@/lib/teams/getTeamStatus";

export interface AppShellProps {
  children: React.ReactNode;
  userRole?: string;
  userEmail?: string;
  assignedStation?: LocationCode | null;
  onStationSwitched?: (newStation: LocationCode) => void;
}

export function AppShell({
  children,
  userRole = "location_operator",
  userEmail,
  assignedStation,
  onStationSwitched,
}: AppShellProps) {
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleCloseRules = useCallback(() => setIsRulesOpen(false), []);
  const handleOpenRules = useCallback(() => setIsRulesOpen(true), []);
  const handleCloseMenu = useCallback(() => setIsMenuOpen(false), []);
  const handleOpenMenu = useCallback(() => setIsMenuOpen(true), []);

  const isSuperAdmin = userRole === "super_admin";

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-background text-foreground">
      {/* 1. Desktop Left Sidebar (always visible on desktop md+) */}
      <AppSidebar
        userRole={userRole}
        userEmail={userEmail}
        assignedStation={assignedStation}
        onOpenRules={handleOpenRules}
      />

      {/* 2. Main Workspace Body */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Mobile Top Header with Left Hamburger Menu Trigger & Direct Sign Out */}
        <header className="md:hidden flex items-center justify-between px-3.5 py-2.5 bg-[#0B132B] text-slate-100 border-b border-[#1E293B] shadow-xs select-none sticky top-0 z-40">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Left Menu Trigger Button */}
            <button
              type="button"
              onClick={handleOpenMenu}
              aria-label="Open left navigation menu"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer border border-[#1E293B] bg-[#141B2B] shrink-0"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="h-6 w-6 rounded-md bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold shadow-2xs shrink-0">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-xs uppercase tracking-wider text-white block leading-tight truncate">
                  Scotland Yard
                </span>
                <span className="text-3xs text-slate-400 font-mono tracking-wide block truncate">
                  {isSuperAdmin
                    ? "Admin Command"
                    : userRole === "pavilion_operator"
                    ? "Pavilion Central"
                    : assignedStation
                    ? `Station ${assignedStation}`
                    : "Field Ops"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {assignedStation && (
              <Badge variant="outline" className="text-3xs font-mono font-bold bg-[#1C2541] border-[#3A506B] text-slate-200">
                {assignedStation}
              </Badge>
            )}

            <form action={logout}>
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="h-8 px-2 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer border border-[#1E293B] bg-[#141B2B] text-2xs gap-1 font-medium"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span className="hidden xs:inline">Sign out</span>
              </button>
            </form>
          </div>
        </header>

        {/* Workspace Main View */}
        <main className="flex-1 flex flex-col">{children}</main>
      </div>

      {/* 3. Global Rules Drawer / Modal */}
      <OperatorRulesDrawer
        isOpen={isRulesOpen}
        onClose={handleCloseRules}
        showTrigger={false}
      />

      {/* 4. Mobile Left Navigation Sidebar Drawer */}
      <MobileMenuDrawer
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        userRole={userRole}
        userEmail={userEmail}
        assignedStation={assignedStation}
        onOpenRules={handleOpenRules}
      />
    </div>
  );
}
