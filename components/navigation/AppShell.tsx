"use client";

import { useState } from "react";
import { AppSidebar } from "./AppSidebar";
import { AppBottomNav } from "./AppBottomNav";
import { OperatorRulesDrawer } from "@/components/location/OperatorRulesDrawer";
import { StationSwitcherModal } from "@/components/location/StationSwitcherModal";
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

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-background text-foreground">
      {/* 1. Desktop Sidebar */}
      <AppSidebar
        userRole={userRole}
        userEmail={userEmail}
        assignedStation={assignedStation}
        onOpenRules={() => setIsRulesOpen(true)}
      />

      {/* 2. Main Workspace Body */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <main className="flex-1 flex flex-col">{children}</main>

        {/* 3. Mobile Instagram-style Bottom Navigation Bar */}
        <AppBottomNav
          userRole={userRole}
          assignedStation={assignedStation}
          onOpenRules={() => setIsRulesOpen(true)}
        />
      </div>

      {/* 4. Global Rules Drawer / Modal */}
      <OperatorRulesDrawer
        isOpen={isRulesOpen}
        onClose={() => setIsRulesOpen(false)}
        showTrigger={false}
      />
    </div>
  );
}
