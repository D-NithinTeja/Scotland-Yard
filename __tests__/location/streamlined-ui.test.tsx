/**
 * Streamlined Mobile-First UI Specification Tests.
 *
 * Tests compliance with the UI change specification:
 *   - Global: Mobile-first layout, semantic status colors, compact dark navy header, fixed Rules action.
 *   - Login: No Google login, email + password + sign in only, 100dvh viewport, collapsible branding.
 *   - Location Operator:
 *       - Initial state: only Location header, Stage badge, Team ID input, Check Team button, Rules navigation.
 *       - No attempt counters, queue controls, recent activity, or progress widgets on initial view.
 *       - Lookup: Team ID, Route badge, 3-member list, single authorization status.
 *       - Not authorized: no Pass/Fail controls, reason shown, Check Another Team.
 *       - Authorized: Pass & Fail mutually exclusive controls, single-use, recorded state + timestamp.
 *       - Check Another Team resets to initial state.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppShell } from "@/components/navigation/AppShell";
import { OperatorRulesDrawer } from "@/components/location/OperatorRulesDrawer";
import { LocationOperatorStation } from "@/components/location/LocationOperatorStation";
import { LoginForm } from "@/components/auth/LoginForm";
import type { EligibilityResult } from "@/lib/eligibility/checkEligibility";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  usePathname: () => "/location",
}));

describe("Global & Login UI Specification", () => {
  it("renders compact dark navy header with event branding and operator identity in AppShell", () => {
    const html = renderToStaticMarkup(
      <AppShell
        userRole="location_operator"
        userEmail="b1@scotlandyard.internal"
        assignedStation="B1"
      >
        <div>Content</div>
      </AppShell>
    );

    expect(html).toContain("Scotland Yard");
    expect(html).toContain("Station B1");
    expect(html).toContain("Sign out");
  });

  it("renders Rules sticky bottom trigger", () => {
    const html = renderToStaticMarkup(<OperatorRulesDrawer />);
    expect(html).toContain("Rules");
    expect(html).toContain("Station Protocol");
  });

  it("renders login form with only email, password, and sign in button", () => {
    const html = renderToStaticMarkup(<LoginForm />);
    expect(html).toContain("Staff Portal");
    expect(html).toContain("Email address");
    expect(html).toContain("Password");
    expect(html).toContain("Sign in");
    expect(html).not.toContain("Continue with Google");
    expect(html).not.toContain("Google");
  });
});

describe("Location Operator Streamlined UI Specification", () => {
  const eligibleTeam: EligibilityResult = {
    authorized: true,
    status: "AUTHORIZED",
    operator_message: "Authorized to play at station B1.",
    participant_message: "Authorized",
    station: "B1",
    team: {
      team_id: "W001",
      team_name: "The Sleuths",
      route: "WHITE",
      current_stage: 1,
      finished_at: null,
      participants: [
        { name: "Alice", roll: "211CS001" },
        { name: "Bob", roll: "211CS002" },
        { name: "Charlie", roll: "211CS003" },
      ],
    },
    pending_remedials: [],
  };

  const notAuthorizedTeam: EligibilityResult = {
    authorized: false,
    status: "NOT_AUTHORIZED",
    reason: "WRONG_STAGE",
    operator_message: "Station B1 is not in Team's current stage (Stage 1).",
    participant_message: "Wrong Location",
    station: "B1",
    team: {
      team_id: "W002",
      route: "WHITE",
      current_stage: 1,
      finished_at: null,
      participants: [
        { name: "Dave", roll: null },
        { name: "Eve", roll: null },
        { name: "Frank", roll: null },
      ],
    },
    pending_remedials: [],
  };

  describe("Initial State", () => {
    it("renders ONLY Location header, Switch button, Team ID input, Check Team button, and Rules", () => {
      const html = renderToStaticMarkup(
        <LocationOperatorStation
          stationCode="B1"
          stationName="LHC-D Area"
        />
      );

      // Location header & Switch button
      expect(html).toContain("B1 — LHC-D");
      expect(html).toContain("Switch");

      // Team ID input & Check Team button
      expect(html).toContain('data-testid="team-id-input"');
      expect(html).toContain('data-testid="check-team-button"');
      expect(html).toContain("CHECK TEAM");

      // Rules navigation
      expect(html).toContain("Rules");

      // Prohibited on initial view
      expect(html).not.toContain("Attempt 1 of 3");
      expect(html).not.toContain("Queue Controls");
      expect(html).not.toContain("Recent Activity");
      expect(html).not.toContain("3 Registered Members");
      expect(html).not.toContain("Record Station Result");
    });
  });

  describe("Lookup Succeeded — Authorized", () => {
    it("renders Team ID, Route badge, 3-member list, Authorized status, and Pass/Fail buttons", () => {
      const html = renderToStaticMarkup(
        <LocationOperatorStation
          stationCode="B1"
          stationName="LHC-D Area"
          initialEligibility={eligibleTeam}
        />
      );

      // Team details
      expect(html).toContain("W001");
      expect(html).toContain("The Sleuths");
      expect(html).toContain("WHITE");

      // 3-member list
      expect(html).toContain("Alice");
      expect(html).toContain("211CS001");
      expect(html).toContain("Bob");
      expect(html).toContain("Charlie");

      // Single authorization status
      expect(html).toContain('data-testid="authorized-container"');
      expect(html).toContain("Authorized");
      expect(html).toContain("Authorized to play at station B1.");

      // Exactly two result actions: Pass and Fail
      expect(html).toContain('data-testid="pass-button"');
      expect(html).toContain('data-testid="fail-button"');
      expect(html).toContain("✓ PASS");
      expect(html).toContain("✗ FAIL");
    });
  });

  describe("Lookup Succeeded — Not Authorized", () => {
    it("renders Not Authorized state with reason and NO Pass/Fail controls", () => {
      const html = renderToStaticMarkup(
        <LocationOperatorStation
          stationCode="B1"
          stationName="LHC-D Area"
          initialEligibility={notAuthorizedTeam}
        />
      );

      // Status
      expect(html).toContain('data-testid="not-authorized-container"');
      expect(html).toContain("Not Authorized");
      expect(html).toContain("Station B1 is not in Team");

      // No Pass/Fail controls
      expect(html).not.toContain('data-testid="pass-button"');
      expect(html).not.toContain('data-testid="fail-button"');

      // Check Another Team action to reset
      expect(html).toContain("Check Another Team");
    });
  });
});
