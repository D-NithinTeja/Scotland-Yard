"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Shield,
  MapPin,
  Building2,
  BarChart3,
  Users,
  Sliders,
  AlertTriangle,
  LogOut,
  BookOpen,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface AppSidebarProps {
  userRole?: string;
  userEmail?: string;
  assignedStation?: string | null;
  onOpenRules?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function AppSidebar({
  userRole = "location_operator",
  userEmail,
  assignedStation,
  onOpenRules,
  isCollapsed: controlledIsCollapsed,
  onToggleCollapse: controlledOnToggleCollapse,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const isControlled = typeof controlledIsCollapsed === "boolean";
  const collapsed = isControlled ? controlledIsCollapsed : internalCollapsed;

  const toggleCollapse = () => {
    if (isControlled && controlledOnToggleCollapse) {
      controlledOnToggleCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  };

  const isSuperAdmin = userRole === "super_admin";
  const isPavilion = userRole === "pavilion_operator" || isSuperAdmin;
  const isLocation = userRole === "location_operator" || isSuperAdmin;

  const navItems = [
    ...(isLocation
      ? [
          {
            label: "Station Terminal",
            href: "/location",
            icon: MapPin,
            badge: assignedStation || undefined,
            description: "Check-in & assessment",
          },
        ]
      : []),
    ...(isPavilion
      ? [
          {
            label: "Pavilion Central",
            href: "/pavilion",
            icon: Building2,
            description: "Stage release & lookup",
          },
        ]
      : []),
    ...(isSuperAdmin
      ? [
          {
            label: "Live Dashboard",
            href: "/admin/dashboard",
            icon: BarChart3,
            description: "Leaderboard & metrics",
          },
          {
            label: "Teams & Rosters",
            href: "/admin/teams",
            icon: Users,
            description: "Manage 120+ teams",
          },
          {
            label: "Staff Provisioning",
            href: "/admin/users",
            icon: UserCheck,
            description: "Operator accounts",
          },
          {
            label: "State Overrides",
            href: "/admin/overrides",
            icon: Sliders,
            description: "Emergency corrections",
          },
          {
            label: "Anomaly Flags",
            href: "/admin/anomalies",
            icon: AlertTriangle,
            description: "Rule violations",
          },
        ]
      : []),
  ];

  return (
    <aside
      className={cn(
        "hidden md:flex flex-col shrink-0 bg-[#0B132B] text-slate-100 border-r border-[#1E293B] min-h-dvh select-none transition-all duration-200 ease-in-out",
        collapsed ? "w-16" : "w-64"
      )}
    >
      {/* 1. Brand Header & Collapse Toggle */}
      <div
        className={cn(
          "p-3.5 border-b border-[#1E293B] flex items-center",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        {!collapsed ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold shadow-2xs shrink-0">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="font-black text-xs uppercase tracking-wider text-white block leading-tight truncate">
                  Scotland Yard
                </span>
                <span className="text-3xs text-slate-400 font-medium tracking-wide block mt-0.5 truncate">
                  Ops Control
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Collapse sidebar"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="h-8 w-8 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold shadow-2xs hover:bg-blue-500/30 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 2. Navigation Links */}
      <nav aria-label="Main Navigation" className="flex-1 p-2 space-y-1 overflow-y-auto">
        {!collapsed && (
          <div className="px-2 py-1 text-3xs font-bold uppercase tracking-widest text-slate-400">
            Workspaces
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/admin" &&
              item.href !== "/location" &&
              item.href !== "/pavilion" &&
              pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "group flex items-center rounded-xl font-semibold transition-all cursor-pointer relative",
                collapsed
                  ? "justify-center h-10 w-full"
                  : "justify-between px-3 py-2.5 text-xs",
                isActive
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-300 hover:text-white hover:bg-slate-800/60"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    "shrink-0 transition-colors",
                    collapsed ? "h-5 w-5" : "h-4 w-4",
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                  )}
                  aria-hidden="true"
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </div>

              {!collapsed && item.badge && (
                <span className="px-1.5 py-0.5 rounded bg-blue-900/60 text-blue-200 border border-blue-500/40 font-mono text-3xs font-bold">
                  {item.badge}
                </span>
              )}

              {collapsed && item.badge && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-400 border border-[#0B132B]" />
              )}
            </Link>
          );
        })}

        {onOpenRules && (
          <div className={cn(collapsed ? "pt-2" : "pt-3")}>
            {!collapsed && (
              <div className="px-2 py-1 text-3xs font-bold uppercase tracking-widest text-slate-400">
                Guidance
              </div>
            )}
            <button
              type="button"
              onClick={onOpenRules}
              title={collapsed ? "Event Rules & Protocols" : undefined}
              className={cn(
                "w-full flex items-center rounded-xl font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer text-left",
                collapsed
                  ? "justify-center h-10"
                  : "gap-2.5 px-3 py-2.5 text-xs"
              )}
            >
              <BookOpen
                className={cn(
                  "text-blue-400 shrink-0",
                  collapsed ? "h-5 w-5" : "h-4 w-4"
                )}
                aria-hidden="true"
              />
              {!collapsed && <span>Event Rules & Protocols</span>}
            </button>
          </div>
        )}
      </nav>

      {/* 3. User Profile & Sign Out Footer */}
      <div className="p-2 border-t border-[#1E293B] bg-[#080D1F] space-y-2">
        {!collapsed ? (
          <>
            <div className="px-2 py-1 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="text-xs font-bold text-white truncate">
                  {userEmail || "Operator Staff"}
                </p>
                <p className="text-3xs text-slate-400 font-mono uppercase tracking-wider mt-0.5">
                  {userRole.replace("_", " ")}
                </p>
              </div>

              {assignedStation && (
                <Badge variant="outline" className="text-3xs font-mono font-bold bg-[#1C2541] border-[#3A506B] text-slate-200">
                  {assignedStation}
                </Badge>
              )}
            </div>

            <form action={logout}>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="w-full h-8 text-xs text-slate-400 hover:text-white hover:bg-slate-800/80 justify-start px-2 cursor-pointer gap-2"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Sign out</span>
              </Button>
            </form>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-1">
            {assignedStation && (
              <span className="font-mono text-3xs font-bold px-1.5 py-0.5 rounded bg-[#1C2541] text-slate-200 border border-[#3A506B]/60" title={`Station ${assignedStation}`}>
                {assignedStation}
              </span>
            )}

            <form action={logout} className="w-full flex justify-center">
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}
