export interface TeamInput {
  team_id?: string;
  team_name?: string | null;
  captain_phone?: string | null;
  captain_email?: string | null;
  participant_1_name?: string;
  participant_1_roll?: string | null;
  participant_2_name?: string;
  participant_2_roll?: string | null;
  participant_3_name?: string;
  participant_3_roll?: string | null;
}

export interface ValidatedTeam {
  team_id: string;
  team_name: string | null;
  captain_phone: string | null;
  captain_email: string | null;
  route: "WHITE" | "MILK" | "DARK";
  current_stage: number;
  participant_1_name: string;
  participant_1_roll: string | null;
  participant_2_name: string;
  participant_2_roll: string | null;
  participant_3_name: string;
  participant_3_roll: string | null;
}

export interface TeamValidationResult {
  valid: boolean;
  errors: string[];
  team?: ValidatedTeam;
}

export const TEAM_ID_REGEX = /^[WMD][0-9]{3}$/;

/**
 * Derives official route name from team ID prefix.
 * W -> WHITE
 * M -> MILK
 * D -> DARK
 */
export function deriveRouteFromTeamId(
  teamId: string
): "WHITE" | "MILK" | "DARK" | null {
  if (!teamId || teamId.length < 1) return null;
  const prefix = teamId.charAt(0).toUpperCase();
  if (prefix === "W") return "WHITE";
  if (prefix === "M") return "MILK";
  if (prefix === "D") return "DARK";
  return null;
}

/**
 * Validates team input for creation according to Scotland Yard domain rules:
 * - team_id matches ^[WMD][0-9]{3}$ (RULE-001)
 * - route derived from team_id prefix (RULE-002)
 * - All 3 participant names are required and non-empty (FR-012, FR-013)
 * - Roll numbers are optional (FR-014)
 * - current_stage initialized to 1
 */
export function validateTeam(input: TeamInput): TeamValidationResult {
  const errors: string[] = [];

  const rawTeamId = input.team_id?.trim()?.toUpperCase() || "";

  if (!rawTeamId) {
    errors.push("team_id is required");
  } else if (!TEAM_ID_REGEX.test(rawTeamId)) {
    errors.push(
      `Invalid team_id format: '${rawTeamId}'. Must match '^[WMD][0-9]{3}$' (e.g., W001, M015, D120).`
    );
  }

  const route = deriveRouteFromTeamId(rawTeamId);
  if (!route && rawTeamId) {
    errors.push(
      `Unable to derive route from team_id prefix '${rawTeamId.charAt(0)}'. Must start with W, M, or D.`
    );
  }

  const p1Name = input.participant_1_name?.trim() || "";
  const p2Name = input.participant_2_name?.trim() || "";
  const p3Name = input.participant_3_name?.trim() || "";

  if (!p1Name) {
    errors.push("participant_1_name is required");
  }
  if (!p2Name) {
    errors.push("participant_2_name is required");
  }
  if (!p3Name) {
    errors.push("participant_3_name is required");
  }

  const rawEmail = input.captain_email?.trim() || "";
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    errors.push(`Invalid captain_email format: '${rawEmail}'.`);
  }

  const rawPhone = input.captain_phone?.trim() || "";
  if (rawPhone && !/^[+]?[\d\s\-().]{7,25}$/.test(rawPhone)) {
    errors.push(`Invalid captain_phone format: '${rawPhone}'.`);
  }

  if (errors.length > 0 || !route) {
    return {
      valid: false,
      errors,
    };
  }

  return {
    valid: true,
    errors: [],
    team: {
      team_id: rawTeamId,
      team_name: input.team_name?.trim() || null,
      captain_phone: rawPhone || null,
      captain_email: rawEmail || null,
      route,
      current_stage: 1,
      participant_1_name: p1Name,
      participant_1_roll: input.participant_1_roll?.trim() || null,
      participant_2_name: p2Name,
      participant_2_roll: input.participant_2_roll?.trim() || null,
      participant_3_name: p3Name,
      participant_3_roll: input.participant_3_roll?.trim() || null,
    },
  };
}
