/**
 * TASK-030 — Tests for Stage Release Verification UI and CardVerificationForm.
 *
 * Requirements satisfied:
 *   - FR-030: Physical card verification step before releasing next stage
 *   - FR-031: Discrepancy logging between card stickers and database
 *   - FR-032: Atomic stage release confirmation
 *   - FR-059: Display official IST timestamps
 *   - NFR-013: Mobile-first responsive UI
 *   - RULE-017 / RULE-018: Strict card vs database integrity rules
 *
 * Acceptance criteria covered:
 *   ✓ Scenario 1: DB complete + sticker checked → green matched indicator
 *   ✓ Scenario 2: DB complete + sticker missing → orange warning; release button enabled
 *   ✓ Scenario 3: DB incomplete + sticker present → red block; release button disabled
 *   ✓ Stage release confirmation shows IST timestamp
 *   ✓ StageReleaseConfirm renders correctly with return button
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CardVerificationForm,
  type VerificationLocation,
} from "@/components/pavilion/CardVerificationForm";
import { StageReleaseConfirm } from "@/components/pavilion/StageReleaseConfirm";

describe("components/pavilion/CardVerificationForm (Unit & Scenario Matrix)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const sampleLocations: VerificationLocation[] = [
    {
      location_code: "A1",
      location_name: "STEP",
      is_db_complete: true,
      completed_at_ist: "23/09/2026, 12:00:00",
    },
    {
      location_code: "A2",
      location_name: "Student Activity Centre (SAC)",
      is_db_complete: true,
      completed_at_ist: "23/09/2026, 12:15:00",
    },
  ];

  it("Scenario 1: renders green matched indicator when DB is complete and sticker is checked", () => {
    // Acceptance criterion: DB complete + sticker checked → green; proceed
    const html = renderToStaticMarkup(
      <CardVerificationForm
        teamId="W001"
        stageNumber={1}
        locations={sampleLocations}
        initialStickers={{ A1: true, A2: true }}
      />
    );

    expect(html).toContain('data-testid="status-A1-matched"');
    expect(html).toContain('data-testid="status-A2-matched"');
    expect(html).toContain("Physical sticker verified &amp; matches database record.");

    // Release button is enabled
    expect(html).toContain('data-testid="release-stage-button"');
    expect(html).not.toContain("cursor-not-allowed");
    expect(html).toContain("RELEASE STAGE 2");
  });

  it("Scenario 2: renders orange warning with discrepancy checkbox when DB is complete and sticker is missing", () => {
    // Acceptance criterion: DB complete + sticker missing → orange warning; release button enabled
    const html = renderToStaticMarkup(
      <CardVerificationForm
        teamId="W001"
        stageNumber={1}
        locations={sampleLocations}
        initialStickers={{ A1: true, A2: false }} // A2 sticker missing!
      />
    );

    // A1 is green
    expect(html).toContain('data-testid="status-A1-matched"');

    // A2 has orange warning
    expect(html).toContain('data-testid="status-A2-warning"');
    expect(html).toContain("Warning: Sticker missing on physical card.");
    expect(html).toContain("database is authoritative");
    expect(html).toContain('data-testid="checkbox-log-discrepancy-A2"');

    // Release button remains ENABLED because database is authoritative
    expect(html).toContain('data-testid="release-stage-button"');
    expect(html).not.toContain("cursor-not-allowed");
    expect(html).toContain("RELEASE STAGE 2");
  });

  it("Scenario 3: renders red block and DISABLES release button when DB is incomplete and sticker is present", () => {
    // Acceptance criterion: DB incomplete + sticker present → red block; release button disabled; anomaly logged
    const incompleteLocations: VerificationLocation[] = [
      {
        location_code: "A1",
        location_name: "STEP",
        is_db_complete: true,
        completed_at_ist: "23/09/2026, 12:00:00",
      },
      {
        location_code: "A2",
        location_name: "Student Activity Centre (SAC)",
        is_db_complete: false, // Incomplete in DB!
        completed_at_ist: null,
      },
    ];

    const html = renderToStaticMarkup(
      <CardVerificationForm
        teamId="W001"
        stageNumber={1}
        locations={incompleteLocations}
        initialStickers={{ A1: true, A2: true }} // But sticker is claimed on physical card!
      />
    );

    // A2 has red block
    expect(html).toContain('data-testid="status-A2-blocked"');
    expect(html).toContain("BLOCKED: Sticker present but NO database completion!");
    expect(html).toContain("Cannot release stage. A sticker is present on card without corresponding database record.");
    expect(html).toContain('data-testid="blocked-warning-text"');

    // Release button MUST BE DISABLED
    expect(html).toContain('disabled=""');
    expect(html).toContain("cursor-not-allowed");
  });
});

describe("components/pavilion/StageReleaseConfirm (Unit)", () => {
  it("renders Stage release confirmation with official IST timestamp and navigation button", () => {
    // Acceptance criterion: Stage release confirmation shows IST timestamp
    const html = renderToStaticMarkup(
      <StageReleaseConfirm
        teamId="W001"
        stageNumber={1}
        transitionedAtIst="23/09/2026, 12:45:00"
      />
    );

    expect(html).toContain('data-testid="stage-release-confirm"');
    expect(html).toContain('data-testid="release-success-heading"');
    expect(html).toContain("STAGE 1 COMPLETE — 23/09/2026, 12:45:00");
    expect(html).toContain("Stage 2 is now released for Team W001.");
    expect(html).toContain('data-testid="return-team-button"');
    expect(html).toContain("RETURN TO TEAM OVERVIEW");
  });

  it("renders appropriate text when stage was already released (idempotency)", () => {
    const html = renderToStaticMarkup(
      <StageReleaseConfirm
        teamId="W001"
        stageNumber={2}
        transitionedAtIst="23/09/2026, 13:10:00"
        alreadyReleased={true}
      />
    );

    expect(html).toContain("STAGE 2 COMPLETE — 23/09/2026, 13:10:00");
    expect(html).toContain("Stage 2 was already released.");
    expect(html).toContain("Team is authorized for Stage 3.");
  });
});
