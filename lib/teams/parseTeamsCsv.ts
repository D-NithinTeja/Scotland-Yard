import {
  deriveRouteFromTeamId,
  TEAM_ID_REGEX,
  type ValidatedTeam,
} from "./validateTeam";

export interface CsvRowError {
  row: number;
  field: string;
  message: string;
}

export interface ParsedTeamRow extends ValidatedTeam {
  row: number;
}

export interface ParseCsvResult {
  valid: boolean;
  errors: CsvRowError[];
  teams: ParsedTeamRow[];
}

/**
 * Splits a CSV line respecting quoted strings with commas.
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // Skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === "," && !insideQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

/**
 * Parses a CSV string of teams, validates all rows, handles BOM & CRLF line endings,
 * and detects internal duplicates.
 *
 * Requirements satisfied:
 *   - FR-010: Bulk team import via CSV
 *   - FR-012 / FR-013: All 3 participant names required
 *   - FR-014: Optional roll numbers
 *   - RULE-001: Team ID pattern ^[WMD][0-9]{3}$
 *   - RULE-002: Route derivation from team_id prefix
 */
export function parseTeamsCsv(csvContent: string): ParseCsvResult {
  const errors: CsvRowError[] = [];
  const teams: ParsedTeamRow[] = [];
  const seenTeamIds = new Set<string>();

  if (!csvContent || !csvContent.trim()) {
    return {
      valid: false,
      errors: [{ row: 0, field: "file", message: "CSV file is empty" }],
      teams: [],
    };
  }

  // 1. Strip UTF-8 BOM if present
  let cleanContent = csvContent;
  if (cleanContent.charCodeAt(0) === 0xfeff) {
    cleanContent = cleanContent.slice(1);
  }

  // 2. Normalize CRLF to LF and split lines
  const lines = cleanContent
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      valid: false,
      errors: [
        {
          row: 0,
          field: "file",
          message: "CSV must contain a header line and at least one data row",
        },
      ],
      teams: [],
    };
  }

  // 3. Parse header line
  const headerTokens = parseCsvLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[\s_-]+/g, "_")
  );

  const getColIndex = (name: string, aliases: string[] = []): number => {
    const allNames = [name, ...aliases];
    return headerTokens.findIndex((h) => allNames.includes(h));
  };

  const teamIdIdx = getColIndex("team_id", ["teamid", "id"]);
  const teamNameIdx = getColIndex("team_name", ["teamname", "name", "team"]);
  const captainPhoneIdx = getColIndex("captain_phone", [
    "phone",
    "captain_mobile",
    "mobile",
    "contact",
    "captain_contact",
  ]);
  const captainEmailIdx = getColIndex("captain_email", [
    "email",
    "captain_mail",
    "mail",
    "email_address",
  ]);
  const p1NameIdx = getColIndex("participant_1_name", [
    "participant_1",
    "p1_name",
    "p1",
  ]);
  const p1RollIdx = getColIndex("participant_1_roll", ["p1_roll", "roll_1"]);
  const p2NameIdx = getColIndex("participant_2_name", [
    "participant_2",
    "p2_name",
    "p2",
  ]);
  const p2RollIdx = getColIndex("participant_2_roll", ["p2_roll", "roll_2"]);
  const p3NameIdx = getColIndex("participant_3_name", [
    "participant_3",
    "p3_name",
    "p3",
  ]);
  const p3RollIdx = getColIndex("participant_3_roll", ["p3_roll", "roll_3"]);

  if (teamIdIdx === -1) {
    errors.push({
      row: 1,
      field: "header",
      message: "Missing required 'team_id' column in CSV header",
    });
  }
  if (p1NameIdx === -1) {
    errors.push({
      row: 1,
      field: "header",
      message: "Missing required 'participant_1_name' column in CSV header",
    });
  }
  if (p2NameIdx === -1) {
    errors.push({
      row: 1,
      field: "header",
      message: "Missing required 'participant_2_name' column in CSV header",
    });
  }
  if (p3NameIdx === -1) {
    errors.push({
      row: 1,
      field: "header",
      message: "Missing required 'participant_3_name' column in CSV header",
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, teams: [] };
  }

  // 4. Validate each data row (rows are 1-indexed; row 1 is header, row 2 is first data row)
  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1; // 1-based line number for user visibility
    const cols = parseCsvLine(lines[i]);

    const teamId = (cols[teamIdIdx] || "").trim().toUpperCase();
    const teamName = teamNameIdx !== -1 ? (cols[teamNameIdx] || "").trim() || null : null;
    const captainPhone = captainPhoneIdx !== -1 ? (cols[captainPhoneIdx] || "").trim() || null : null;
    const captainEmail = captainEmailIdx !== -1 ? (cols[captainEmailIdx] || "").trim() || null : null;
    const p1Name = (cols[p1NameIdx] || "").trim();
    const p1Roll = p1RollIdx !== -1 ? (cols[p1RollIdx] || "").trim() || null : null;
    const p2Name = (cols[p2NameIdx] || "").trim();
    const p2Roll = p2RollIdx !== -1 ? (cols[p2RollIdx] || "").trim() || null : null;
    const p3Name = (cols[p3NameIdx] || "").trim();
    const p3Roll = p3RollIdx !== -1 ? (cols[p3RollIdx] || "").trim() || null : null;

    // Validate team_id
    if (!teamId) {
      errors.push({
        row: rowNum,
        field: "team_id",
        message: "team_id is required",
      });
    } else if (!TEAM_ID_REGEX.test(teamId)) {
      errors.push({
        row: rowNum,
        field: "team_id",
        message: `Invalid team_id format: '${teamId}'. Must match '^[WMD][0-9]{3}$' (e.g., W001, M015, D120).`,
      });
    } else if (seenTeamIds.has(teamId)) {
      // Internal duplicate within CSV caught before DB query
      errors.push({
        row: rowNum,
        field: "team_id",
        message: `Duplicate team_id '${teamId}' found within CSV file`,
      });
    } else {
      seenTeamIds.add(teamId);
    }

    const route = deriveRouteFromTeamId(teamId);

    // Validate optional captain contact formats
    if (captainEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(captainEmail)) {
      errors.push({
        row: rowNum,
        field: "captain_email",
        message: `Invalid captain_email format: '${captainEmail}'`,
      });
    }

    if (captainPhone && !/^[+]?[\d\s\-().]{7,25}$/.test(captainPhone)) {
      errors.push({
        row: rowNum,
        field: "captain_phone",
        message: `Invalid captain_phone format: '${captainPhone}'`,
      });
    }

    // Validate participant names
    if (!p1Name) {
      errors.push({
        row: rowNum,
        field: "participant_1_name",
        message: "participant_1_name is required",
      });
    }
    if (!p2Name) {
      errors.push({
        row: rowNum,
        field: "participant_2_name",
        message: "participant_2_name is required",
      });
    }
    if (!p3Name) {
      errors.push({
        row: rowNum,
        field: "participant_3_name",
        message: "participant_3_name is required",
      });
    }

    if (teamId && route && p1Name && p2Name && p3Name) {
      teams.push({
        row: rowNum,
        team_id: teamId,
        team_name: teamName,
        captain_phone: captainPhone,
        captain_email: captainEmail,
        route,
        current_stage: 1,
        participant_1_name: p1Name,
        participant_1_roll: p1Roll,
        participant_2_name: p2Name,
        participant_2_roll: p2Roll,
        participant_3_name: p3Name,
        participant_3_roll: p3Roll,
      });
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      teams: [],
    };
  }

  return {
    valid: true,
    errors: [],
    teams,
  };
}
