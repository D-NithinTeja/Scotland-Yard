/**
 * TASK-017 — Tests for Team Management & CSV Import UI.
 *
 * Requirements satisfied:
 *   - FR-010: Bulk team import via CSV
 *   - FR-011: Admin team management (Create, Read, Update)
 *   - FR-012 / FR-013: All 3 participant names required
 *   - FR-014: Optional roll numbers
 *   - FR-015: Edit participant names without altering team_id, route, or current_stage
 *   - RULE-001: Team ID pattern ^[WMD][0-9]{3}$
 *   - RULE-002: Route derivation from team_id prefix
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TeamTable, type TeamData } from "@/components/admin/TeamTable";
import { TeamForm } from "@/components/admin/TeamForm";
import { CsvImport } from "@/components/admin/CsvImport";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// Mock Supabase server client
const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

describe("components/admin/TeamTable.tsx (Unit)", () => {
  const sampleTeams: TeamData[] = [
    {
      team_id: "W001",
      route: "WHITE",
      current_stage: 1,
      finished_at: null,
      participant_1_name: "Alice Smith",
      participant_1_roll: "211CS101",
      participant_2_name: "Bob Jones",
      participant_2_roll: null,
      participant_3_name: "Charlie Brown",
      participant_3_roll: "211CS103",
    },
    {
      team_id: "M015",
      route: "MILK",
      current_stage: 2,
      finished_at: null,
      participant_1_name: "Diana Prince",
      participant_1_roll: null,
      participant_2_name: "Edward Norton",
      participant_2_roll: "211EC105",
      participant_3_name: "Fiona Gallagher",
      participant_3_roll: null,
    },
    {
      team_id: "D120",
      route: "DARK",
      current_stage: 3,
      finished_at: "2026-09-23T10:00:00.000Z",
      participant_1_name: "George Clark",
      participant_1_roll: "211ME107",
      participant_2_name: "Hannah Abbott",
      participant_2_roll: null,
      participant_3_name: "Ian Wright",
      participant_3_roll: "211EE109",
    },
  ];

  it("renders teams list with team IDs, route badges, participant names, and edit links", () => {
    const html = renderToStaticMarkup(<TeamTable initialTeams={sampleTeams} />);

    expect(html).toContain("W001");
    expect(html).toContain("White Route");
    expect(html).toContain("Alice Smith");
    expect(html).toContain("211CS101");

    expect(html).toContain("M015");
    expect(html).toContain("Milk Route");
    expect(html).toContain("Diana Prince");

    expect(html).toContain("D120");
    expect(html).toContain("Dark Route");
    expect(html).toContain("Finished");

    expect(html).toContain('href="/admin/teams/W001/edit"');
    expect(html).toContain('href="/admin/teams/M015/edit"');
    expect(html).toContain('href="/admin/teams/D120/edit"');
  });

  it("renders empty state message when no teams exist", () => {
    const html = renderToStaticMarkup(<TeamTable initialTeams={[]} />);
    expect(html).toContain("No teams registered yet");
  });
});

describe("components/admin/TeamForm.tsx (Unit)", () => {
  it("renders create mode with team_id input, format hints, and 3 participant fields", () => {
    const html = renderToStaticMarkup(<TeamForm mode="create" />);

    expect(html).toContain("Create New Team");
    expect(html).toContain('id="team-id-input"');
    expect(html).toContain("Format: W (White), M (Milk), or D (Dark)");
    expect(html).toContain('id="p1-name"');
    expect(html).toContain('id="p2-name"');
    expect(html).toContain('id="p3-name"');
    expect(html).toContain("Create Team");
  });

  it("renders edit mode with immutable team_id and route badge", () => {
    const initialData = {
      team_id: "W042",
      route: "WHITE" as const,
      participant_1_name: "Alice",
      participant_1_roll: "R01",
      participant_2_name: "Bob",
      participant_2_roll: "R02",
      participant_3_name: "Charlie",
      participant_3_roll: "R03",
    };

    const html = renderToStaticMarkup(
      <TeamForm mode="edit" initialData={initialData} />
    );

    expect(html).toContain("Edit Team W042");
    expect(html).toContain("W042");
    expect(html).toContain("WHITE ROUTE (Immutable)");
    expect(html).toContain('value="Alice"');
    expect(html).toContain('value="Bob"');
    expect(html).toContain('value="Charlie"');
    expect(html).toContain("Update Participant Details");
  });
});

describe("components/admin/CsvImport.tsx (Unit)", () => {
  it("renders CSV import controls, template download button, and domain guidelines", () => {
    const html = renderToStaticMarkup(<CsvImport />);

    expect(html).toContain("Bulk Team CSV Import");
    expect(html).toContain("Download CSV Template");
    expect(html).toContain('id="csv-file-input"');
    expect(html).toContain("Upload &amp; Import Teams");
    expect(html).toContain("All-or-Nothing Atomic Import");
    expect(html).toContain("^[WMD][0-9]{3}$");
  });
});

describe("Admin Team Pages (Server Components)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders AdminTeamsPage correctly with teams data", async () => {
    mockFrom.mockReturnValueOnce({
      select: () => ({
        order: () =>
          Promise.resolve({
            data: [
              {
                team_id: "W001",
                route: "WHITE",
                current_stage: 1,
                participant_1_name: "A",
                participant_2_name: "B",
                participant_3_name: "C",
              },
            ],
            error: null,
          }),
      }),
    });

    const { default: AdminTeamsPage } = await import(
      "@/app/(admin)/admin/teams/page"
    );

    const jsx = await AdminTeamsPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Team Management");
    expect(html).toContain("Import CSV");
    expect(html).toContain("Add Team");
    expect(html).toContain("W001");
  });

  it("renders NewTeamPage correctly", async () => {
    const { default: NewTeamPage } = await import(
      "@/app/(admin)/admin/teams/new/page"
    );

    const jsx = NewTeamPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Add New Team");
    expect(html).toContain("Create New Team");
  });

  it("renders ImportTeamsPage correctly", async () => {
    const { default: ImportTeamsPage } = await import(
      "@/app/(admin)/admin/teams/import/page"
    );

    const jsx = ImportTeamsPage();
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Import Teams from CSV");
    expect(html).toContain("Bulk Team CSV Import");
  });

  it("renders EditTeamPage with team details when team exists", async () => {
    mockFrom.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: {
                team_id: "M010",
                route: "MILK",
                current_stage: 1,
                participant_1_name: "Alice",
                participant_2_name: "Bob",
                participant_3_name: "Charlie",
              },
              error: null,
            }),
        }),
      }),
    });

    const { default: EditTeamPage } = await import(
      "@/app/(admin)/admin/teams/[team_id]/edit/page"
    );

    const jsx = await EditTeamPage({
      params: Promise.resolve({ team_id: "M010" }),
    });

    const html = renderToStaticMarkup(jsx);
    expect(html).toContain("Edit Team M010");
    expect(html).toContain("MILK ROUTE (Immutable)");
  });
});
