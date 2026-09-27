"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Shield,
  X,
  BarChart3,
  Users,
  UserCheck,
  Sliders,
  AlertTriangle,
  MapPin,
  Building2,
  BookOpen,
  LogOut,
  Loader2,
} from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface MobileMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  userEmail?: string;
  assignedStation?: string | null;
  onOpenRules?: () => void;
}

export function MobileMenuDrawer({
  isOpen,
  onClose,
  userRole = "location_operator",
  userEmail,
  assignedStation,
  onOpenRules,
}: MobileMenuDrawerProps) {
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Close drawer ONLY when the route actually changes
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      onClose();
    }
  }, [pathname, onClose]);

  // Handle escape key and body scroll lock
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSuperAdmin = userRole === "super_admin";
  const isPavilion = userRole === "pavilion_operator" || isSuperAdmin;
  const isLocation = userRole === "location_operator" || isSuperAdmin;

  async function handleLogoutClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 md:hidden flex justify-start">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Left Sidebar Drawer Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Navigation Menu"
        className="relative w-full max-w-xs bg-[#0B132B] text-slate-100 h-full flex flex-col z-10 shadow-2xl border-r border-[#1E293B] animate-in slide-in-from-left duration-200 ease-out"
      >
        {/* Header */}
        <div className="p-4 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-bold shadow-2xs">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <span className="font-black text-xs uppercase tracking-wider text-white block leading-tight">
                Scotland Yard
              </span>
              <span className="text-3xs text-slate-400 font-medium tracking-wide block">
                Ops Navigation
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* User Card */}
        <div className="p-3.5 mx-3 mt-3 rounded-xl bg-[#141b2b] border border-[#1E293B]">
          <div className="flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <p className="text-xs font-bold text-white truncate">
                {userEmail || "Operator Staff"}
              </p>
              <p className="text-3xs text-blue-400 font-mono uppercase tracking-wider mt-0.5 font-semibold">
                {userRole.replace("_", " ")}
              </p>
            </div>
            {assignedStation && (
              <Badge variant="outline" className="text-3xs font-mono font-bold bg-[#1C2541] border-[#3A506B] text-slate-200 shrink-0">
                {assignedStation}
              </Badge>
            )}
          </div>
        </div>

        {/* Navigation Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Admin Workspaces */}
          {isSuperAdmin && (
            <div className="space-y-1">
              <span className="px-2 text-3xs font-bold uppercase tracking-widest text-slate-400 block mb-1.5">
                Admin Workspaces
              </span>

              <Link
                href="/admin/dashboard"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname === "/admin/dashboard" || pathname === "/admin"
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <BarChart3 className="h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
                <span>Live Dashboard</span>
              </Link>

              <Link
                href="/admin/teams"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/admin/teams")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <Users className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>Team Management</span>
              </Link>

              <Link
                href="/admin/users"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/admin/users")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>Staff &amp; Volunteers</span>
              </Link>

              <Link
                href="/admin/overrides"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/admin/overrides")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <Sliders className="h-4 w-4 shrink-0 text-purple-400" aria-hidden="true" />
                <span>State Overrides</span>
              </Link>

              <Link
                href="/admin/anomalies"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/admin/anomalies")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>Anomaly Flags</span>
              </Link>
            </div>
          )}

          {/* Operational Terminals */}
          <div className="space-y-1">
            <span className="px-2 text-3xs font-bold uppercase tracking-widest text-slate-400 block mb-1.5">
              Field Operations
            </span>

            {isLocation && (
              <Link
                href="/location"
                onClick={onClose}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/location")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <div className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
                  <span>Station Terminal</span>
                </div>
                {assignedStation && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-900/60 text-blue-200 border border-blue-500/40 font-mono text-3xs font-bold">
                    {assignedStation}
                  </span>
                )}
              </Link>
            )}

            {isPavilion && (
              <Link
                href="/pavilion"
                onClick={onClose}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer",
                  pathname.startsWith("/pavilion")
                    ? "bg-blue-600 text-white shadow-xs font-bold"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                )}
              >
                <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span>Pavilion Central</span>
              </Link>
            )}
          </div>

          {/* Guidance */}
          {onOpenRules && (
            <div className="space-y-1">
              <span className="px-2 text-3xs font-bold uppercase tracking-widest text-slate-400 block mb-1.5">
                Guidance
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRules();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <BookOpen className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>Event Rules &amp; Protocols</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer with Sign Out */}
        <div className="p-3 border-t border-[#1E293B] bg-[#080D1F]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoggingOut}
            onClick={handleLogoutClick}
            className="w-full h-9 text-xs text-slate-400 hover:text-white hover:bg-slate-800/80 justify-start px-2 cursor-pointer gap-2 font-medium"
          >
            {isLoggingOut ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden="true" />
                <span>Signing out…</span>
              </>
            ) : (
              <>
                <LogOut className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>Sign out</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
