"use client";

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
}

export function AppSidebar({
  userRole = "location_operator",
  userEmail,
  assignedStation,
  onOpenRules,
}: AppSidebarProps) {
  const pathname = usePathname();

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
    <aside className="hidden md:flex flex-col w-64 shrink-0 bg-[#0B132B] text-slate-100 border-r border-[#1E293B] min-h-dvh select-none">
      {/* 1. Brand Header */}
      <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold shadow-2xs">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-black text-sm uppercase tracking-wider text-white block leading-tight">
              Scotland Yard
            </span>
            <span className="text-2xs text-slate-400 font-medium tracking-wide block mt-0.5">
              Operations Control
            </span>
          </div>
        </div>
      </div>

      {/* 2. Navigation Links */}
      <nav aria-label="Main Navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="px-2 py-1.5 text-3xs font-bold uppercase tracking-widest text-slate-400">
          Workspaces
        </div>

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
              className={cn(
                "group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                isActive
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-300 hover:text-white hover:bg-slate-800/60"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                  )}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </div>

              {item.badge && (
                <span className="px-1.5 py-0.5 rounded bg-blue-900/60 text-blue-200 border border-blue-500/40 font-mono text-3xs font-bold">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}

        {onOpenRules && (
          <div className="pt-3">
            <div className="px-2 py-1.5 text-3xs font-bold uppercase tracking-widest text-slate-400">
              Guidance
            </div>
            <button
              type="button"
              onClick={onOpenRules}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
            >
              <BookOpen className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />
              <span>Event Rules & Protocols</span>
            </button>
          </div>
        )}
      </nav>

      {/* 3. User Profile & Sign Out Footer */}
      <div className="p-3 border-t border-[#1E293B] bg-[#080D1F] space-y-2">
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
      </div>
    </aside>
  );
}
