"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { toIST } from "@/lib/utils/time";
import type { DashboardStats } from "@/lib/admin/getDashboardStats";

export interface DashboardRealtimeConfig {
  onEvent: () => void;
  onStatusChange?: (status: string) => void;
  supabaseClient?: any;
}

export interface DashboardSubscription {
  unsubscribe: () => void;
}

/**
 * Subscribes to Supabase Realtime changes across all tables affecting the admin dashboard.
 * Exported for direct testability and lifecycle verification without React render overhead.
 */
export function subscribeDashboardRealtime(
  config: DashboardRealtimeConfig
): DashboardSubscription {
  const supabase = config.supabaseClient || createClient();
  const channel = supabase.channel("admin-dashboard-realtime");

  channel
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "location_completions" },
      () => config.onEvent()
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "stage_transitions" },
      () => config.onEvent()
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "anomaly_flags" },
      () => config.onEvent()
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "card_replacements" },
      () => config.onEvent()
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "game_attempts" },
      () => config.onEvent()
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "teams" },
      () => config.onEvent()
    )
    .subscribe((status: string) => {
      if (config.onStatusChange) {
        config.onStatusChange(status);
      }
    });

  return {
    unsubscribe: () => {
      supabase.removeChannel(channel);
    },
  };
}

export interface UseDashboardRealtimeOptions {
  pollingIntervalMs?: number;
  enabled?: boolean;
}

export interface UseDashboardRealtimeResult {
  stats: DashboardStats;
  isLive: boolean;
  lastUpdated: string;
  refresh: () => Promise<void>;
  isRefreshing: boolean;
  error: string | null;
}

/**
 * Custom React hook for live admin dashboard updates via Supabase Realtime.
 *
 * Requirements satisfied:
 *   - FR-041: Real-time dashboard updates
 *   - NFR-003: Real-time monitoring cadence
 */
export function useDashboardRealtime(
  initialStats: DashboardStats,
  options: UseDashboardRealtimeOptions = {}
): UseDashboardRealtimeResult {
  const { pollingIntervalMs = 0, enabled = false } = options;

  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [isLive, setIsLive] = useState(enabled);
  const isLiveRef = useRef(enabled);
  const [lastUpdated, setLastUpdated] = useState<string>(
    initialStats.generated_at_ist || toIST(new Date())
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  const fetchDashboard = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const res = await fetch("/api/admin/dashboard", {
        method: "GET",
        headers: { "Cache-Control": "no-cache" },
      });

      if (!res.ok) {
        throw new Error(`Dashboard API responded with status ${res.status}`);
      }

      const data: DashboardStats = await res.json();
      if (isMountedRef.current) {
        setStats(data);
        setLastUpdated(data.generated_at_ist || toIST(new Date()));
        setError(null);
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setError(err.message || "Failed to update dashboard data");
      }
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

  // Trigger refetch with debouncing
  const triggerDebouncedRefetch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      fetchDashboard();
    }, 400);
  }, [fetchDashboard]);

  useEffect(() => {
    isMountedRef.current = true;
    if (!enabled) return;

    let sub: DashboardSubscription | null = null;

    try {
      sub = subscribeDashboardRealtime({
        onEvent: () => triggerDebouncedRefetch(),
        onStatusChange: (status: string) => {
          if (!isMountedRef.current) return;
          if (status === "SUBSCRIBED") {
            isLiveRef.current = true;
            setIsLive(true);
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            isLiveRef.current = false;
            setIsLive(false);
          }
        },
      });
    } catch {
      isLiveRef.current = false;
      setIsLive(false);
    }

    // Graceful fallback: Polling interval if Realtime is not active and polling requested
    let pollingInterval: NodeJS.Timeout | null = null;
    if (pollingIntervalMs > 0) {
      pollingInterval = setInterval(() => {
        if (!isLiveRef.current) {
          fetchDashboard();
        }
      }, pollingIntervalMs);
    }

    // Cleanup on unmount (prevent memory leaks)
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (pollingInterval) {
        clearInterval(pollingInterval);
      }
      if (sub) {
        sub.unsubscribe();
      }
    };
  }, [enabled, fetchDashboard, triggerDebouncedRefetch, pollingIntervalMs]);

  return {
    stats,
    isLive,
    lastUpdated,
    refresh: fetchDashboard,
    isRefreshing,
    error,
  };
}
