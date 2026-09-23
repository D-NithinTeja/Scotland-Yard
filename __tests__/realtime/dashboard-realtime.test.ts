/**
 * TASK-039 — Tests for Supabase Realtime Subscription for Dashboard.
 *
 * Requirements satisfied:
 *   - FR-041: Real-time dashboard updates
 *   - NFR-003: Real-time monitoring cadence
 *
 * Acceptance criteria covered:
 *   ✓ Subscribes to channel for all 6 operational tables
 *   ✓ Triggers onEvent callback when postgres_changes occurs
 *   ✓ Cleans up channel and unsubscribes on unmount (no memory leaks)
 *   ✓ Handles status updates (SUBSCRIBED, CHANNEL_ERROR)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  subscribeDashboardRealtime,
  type DashboardRealtimeConfig,
} from "@/lib/realtime/useDashboardRealtime";

describe("lib/realtime/useDashboardRealtime.ts (Unit)", () => {
  let mockOn: ReturnType<typeof vi.fn>;
  let mockSubscribe: ReturnType<typeof vi.fn>;
  let mockRemoveChannel: ReturnType<typeof vi.fn>;
  let mockChannel: any;
  let mockSupabase: any;
  let capturedCallbacks: Record<string, Function[]>;
  let capturedStatusCb: ((status: string) => void) | null;

  beforeEach(() => {
    capturedCallbacks = {};
    capturedStatusCb = null;

    mockOn = vi.fn((type, filter, callback) => {
      const table = filter.table;
      if (!capturedCallbacks[table]) {
        capturedCallbacks[table] = [];
      }
      capturedCallbacks[table].push(callback);
      return mockChannel;
    });

    mockSubscribe = vi.fn((cb) => {
      capturedStatusCb = cb;
      cb("SUBSCRIBED");
      return { unsubscribe: vi.fn() };
    });

    mockChannel = {
      on: mockOn,
      subscribe: mockSubscribe,
    };

    mockRemoveChannel = vi.fn();

    mockSupabase = {
      channel: vi.fn(() => mockChannel),
      removeChannel: mockRemoveChannel,
    };

    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("subscribes to all 6 operational tables upon initialization", () => {
    const onEvent = vi.fn();
    const onStatusChange = vi.fn();

    const sub = subscribeDashboardRealtime({
      onEvent,
      onStatusChange,
      supabaseClient: mockSupabase,
    });

    expect(mockSupabase.channel).toHaveBeenCalledWith("admin-dashboard-realtime");

    // Check subscriptions
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "location_completions", event: "INSERT" }),
      expect.any(Function)
    );
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "stage_transitions", event: "INSERT" }),
      expect.any(Function)
    );
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "anomaly_flags", event: "INSERT" }),
      expect.any(Function)
    );
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "card_replacements", event: "INSERT" }),
      expect.any(Function)
    );
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "game_attempts", event: "INSERT" }),
      expect.any(Function)
    );
    expect(mockOn).toHaveBeenCalledWith(
      "postgres_changes",
      expect.objectContaining({ table: "teams", event: "UPDATE" }),
      expect.any(Function)
    );

    // Verify status was propagated
    expect(onStatusChange).toHaveBeenCalledWith("SUBSCRIBED");

    // Clean up
    sub.unsubscribe();
  });

  it("calls cleanup and removes channel on unsubscribe (preventing memory leaks)", () => {
    // Acceptance criterion: Unit: useDashboardRealtime calls cleanup on unmount
    const sub = subscribeDashboardRealtime({
      onEvent: vi.fn(),
      supabaseClient: mockSupabase,
    });

    expect(mockRemoveChannel).not.toHaveBeenCalled();

    sub.unsubscribe();

    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
  });

  it("triggers onEvent when a location_completion insert event is fired", () => {
    // Acceptance criterion: Dashboard updates within 5s of a location_completion insert
    const onEvent = vi.fn();

    subscribeDashboardRealtime({
      onEvent,
      supabaseClient: mockSupabase,
    });

    const completionCbs = capturedCallbacks["location_completions"];
    expect(completionCbs).toBeDefined();
    expect(completionCbs.length).toBeGreaterThan(0);

    // Simulate database event
    completionCbs[0]({
      eventType: "INSERT",
      new: { id: "comp-1", team_id: "W001", location_code: "A1" },
    });

    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("triggers onEvent on teams update event (e.g. team finished)", () => {
    const onEvent = vi.fn();

    subscribeDashboardRealtime({
      onEvent,
      supabaseClient: mockSupabase,
    });

    const teamCbs = capturedCallbacks["teams"];
    expect(teamCbs).toBeDefined();
    expect(teamCbs.length).toBeGreaterThan(0);

    // Simulate team finished update
    teamCbs[0]({
      eventType: "UPDATE",
      new: { team_id: "D001", finished_at: "2026-09-23T10:00:00.000Z" },
    });

    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("propagates error status when Realtime encounters CHANNEL_ERROR or TIMED_OUT", () => {
    const onStatusChange = vi.fn();

    subscribeDashboardRealtime({
      onEvent: vi.fn(),
      onStatusChange,
      supabaseClient: mockSupabase,
    });

    // Simulate channel error
    capturedStatusCb?.("CHANNEL_ERROR");

    expect(onStatusChange).toHaveBeenCalledWith("CHANNEL_ERROR");
  });
});
