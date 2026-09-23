/**
 * Helper to get a human-readable Team Name for any team in Scotland Yard.
 * If team_name is set, uses it. Otherwise derives a friendly readable fallback
 * from participant 1 (e.g. "Team Alice") or falls back to "Team {team_id}".
 */
export function getTeamDisplayName(team?: {
  team_id?: string;
  team_name?: string | null;
  participant_1_name?: string | null;
} | null): string {
  if (!team) return "Unknown Team";

  if (team.team_name && team.team_name.trim().length > 0) {
    return team.team_name.trim();
  }

  if (team.participant_1_name && team.participant_1_name.trim().length > 0) {
    return `Team ${team.participant_1_name.trim()}`;
  }

  if (team.team_id) {
    return `Team ${team.team_id}`;
  }

  return "Unknown Team";
}
