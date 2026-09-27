"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Building2, BarChart3, BookOpen, Menu } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AppBottomNavProps {
  userRole?: string;
  assignedStation?: string | null;
  onOpenRules: () => void;
  onOpenMenu?: () => void;
}

export function AppBottomNav({
  userRole = "location_operator",
  assignedStation,
  onOpenRules,
  onOpenMenu,
}: AppBottomNavProps) {
  const pathname = usePathname();

  const isSuperAdmin = userRole === "super_admin";
  const isPavilion = userRole === "pavilion_operator" || isSuperAdmin;
  const isLocation = userRole === "location_operator" || isSuperAdmin;

  // Dynamically build active tabs list
  const navTabs = [
    ...(isLocation
      ? [
          {
            id: "station",
            label: "Station",
            href: "/location",
            icon: MapPin,
            badge: assignedStation || undefined,
            isActive: pathname.startsWith("/location"),
          },
        ]
      : []),
    ...(isPavilion
      ? [
          {
            id: "pavilion",
            label: "Pavilion",
            href: "/pavilion",
            icon: Building2,
            isActive: pathname.startsWith("/pavilion"),
          },
        ]
      : []),
    ...(isSuperAdmin
      ? [
          {
            id: "admin",
            label: "Admin",
            href: "/admin/dashboard",
            icon: BarChart3,
            isActive: pathname.startsWith("/admin"),
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden sticky bottom-0 left-0 right-0 z-40 bg-[#0B132B]/95 dark:bg-[#0B132B]/95 backdrop-blur-md border-t border-[#1E293B] shadow-2xl pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-stretch justify-around h-15 max-w-lg mx-auto px-1">
        {/* Workspace Navigation Tabs */}
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={cn(
                "flex-1 flex flex-col items-center justify-center py-1.5 px-1 text-center transition-all touch-manipulation select-none relative group cursor-pointer",
                tab.isActive
                  ? "text-blue-400 font-bold"
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              {/* Active top line indicator */}
              {tab.isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)]" />
              )}

              <div className="relative flex items-center justify-center">
                <Icon
                  className={cn(
                    "h-5 w-5 transition-transform group-active:scale-90",
                    tab.isActive ? "text-blue-400 stroke-[2.5]" : "text-slate-400"
                  )}
                  aria-hidden="true"
                />
                {tab.badge && (
                  <span className="absolute -top-1.5 -right-3 px-1 py-0.2 bg-blue-600 text-white text-3xs font-mono font-bold rounded-full leading-none border border-blue-400/40">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-3xs tracking-tight mt-1 truncate max-w-[56px]">
                {tab.label}
              </span>
            </Link>
          );
        })}

        {/* All Workspaces Menu Drawer Trigger */}
        {onOpenMenu && (
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex-1 flex flex-col items-center justify-center py-1.5 px-1 text-center text-slate-400 hover:text-slate-200 transition-all touch-manipulation select-none relative group cursor-pointer"
          >
            <div className="flex items-center justify-center">
              <Menu
                className="h-5 w-5 text-slate-300 group-active:scale-90 transition-transform"
                aria-hidden="true"
              />
            </div>
            <span className="text-3xs tracking-tight mt-1 truncate max-w-[56px] font-medium text-slate-300">
              Menu
            </span>
          </button>
        )}

        {/* Rules Action Tab */}
        <button
          type="button"
          onClick={onOpenRules}
          className="flex-1 flex flex-col items-center justify-center py-1.5 px-1 text-center text-slate-400 hover:text-slate-200 transition-all touch-manipulation select-none relative group cursor-pointer"
        >
          <div className="flex items-center justify-center">
            <BookOpen
              className="h-5 w-5 text-amber-400 group-active:scale-90 transition-transform"
              aria-hidden="true"
            />
          </div>
          <span className="text-3xs tracking-tight mt-1 truncate max-w-[56px] font-medium text-amber-300">
            Rules
          </span>
        </button>
      </div>
    </nav>
  );
}
