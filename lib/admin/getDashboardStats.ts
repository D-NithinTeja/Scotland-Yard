import { toIST } from "@/lib/utils/time";

export interface DashboardTeamFinish {
  rank: number;
  team_id: string;
  team_name?: string | null;
  route: string;
  finished_at: string;
  finished_at_ist: string;
}

export interface DashboardCompletion {
  id: string;
  team_id: string;
  location_code: string;
  completion_type: string;
  completed_at: string;
  completed_at_ist: string;
}

export interface DashboardFailure {
  id: string;
  team_id: string;
  location_code: string;
  attempt_number: number;
  created_at: string;
  created_at_ist: string;
}

export interface DashboardStats {
  total_teams: number;
  by_route: {
    WHITE: number;
    MILK: number;
    DARK: number;
  };
  by_stage: {
    stage_1: number;
    stage_2: number;
    stage_3: number;
    finished: number;
  };
  remedial_count: number;
  finished_count: number;
  unresolved_anomalies: number;
  card_replacements_count: number;
  finish_order: DashboardTeamFinish[];
  recent_completions: DashboardCompletion[];
  recent_failures: DashboardFailure[];
  generated_at: string;
  generated_at_ist: string;
}

/**
 * Fetches all aggregated event stats for the admin dashboard in parallel.
 * Avoids N+1 queries and uses bounded limits on audit & feed logs.
 *
 * Requirements satisfied:
 *   - FR-041: Aggregated metrics: total teams, by route, by stage, remedial count,
 *             recent activity, finish order.
 *   - FR-059: IST timestamp formatting.
 *   - NFR-002: Parallel queries scalable for event day.
 */
export async function getDashboardStats(supabase: any): Promise<DashboardStats> {
  const now = new Date();

  // Run all 6 aggregate queries in parallel
  const [
    teamsRes,
    remedialsRes,
    anomaliesRes,
    cardsRes,
    completionsRes,
    failuresRes,
  ] = await Promise.all([
    // 1. All teams (used for total_teams, by_route, by_stage, finished_count, finish_order)
    supabase
      .from("teams")
      .select("team_id, team_name, route, current_stage, finished_at")
      .order("finished_at", { ascending: true, nullsFirst: false }),

    // 2. Pending remedials (count distinct team_id)
    supabase
      .from("remedial_assignments")
      .select("team_id")
      .eq("status", "PENDING"),

    // 3. Unresolved anomalies count
    supabase
      .from("anomaly_flags")
      .select("id", { count: "exact" })
      .eq("resolved", false),

    // 4. Card replacements count
    supabase
      .from("card_replacements")
      .select("id", { count: "exact" }),

    // 5. Recent location completions (last 10)
    (() => {
      const q = supabase
        .from("location_completions")
        .select("id, team_id, location_code, completion_type, completed_at");
      const ordered = typeof (q as any).order === "function" ? (q as any).order("completed_at", { ascending: false }) : q;
      return typeof (ordered as any).limit === "function" ? (ordered as any).limit(10) : ordered;
    })(),

    // 6. Recent game failures (last 10 FAIL attempts)
    (() => {
      const q = supabase
        .from("game_attempts")
        .select("id, team_id, location_code, attempt_number, created_at")
        .eq("result", "FAIL");
      const ordered = typeof (q as any).order === "function" ? (q as any).order("created_at", { ascending: false }) : q;
      return typeof (ordered as any).limit === "function" ? (ordered as any).limit(10) : ordered;
    })(),
  ]);

  if (teamsRes.error) {
    throw new Error(`Failed to load teams: ${teamsRes.error.message}`);
  }
  if (remedialsRes.error) {
    throw new Error(`Failed to load remedials: ${remedialsRes.error.message}`);
  }

  const teams = teamsRes.data || [];
  const total_teams = teams.length;

  // By Route counts
  const by_route = {
    WHITE: 0,
    MILK: 0,
    DARK: 0,
  };

  // By Stage counts (Finished teams tracked separately in by_stage.finished)
  const by_stage = {
    stage_1: 0,
    stage_2: 0,
    stage_3: 0,
    finished: 0,
  };

  let finished_count = 0;
  const finishedTeams: any[] = [];

  for (const team of teams) {
    // Route aggregation
    if (team.route === "WHITE") by_route.WHITE++;
    else if (team.route === "MILK") by_route.MILK++;
    else if (team.route === "DARK") by_route.DARK++;

    // Stage aggregation
    if (team.finished_at) {
      finished_count++;
      by_stage.finished++;
      finishedTeams.push(team);
    } else {
      if (team.current_stage === 1) by_stage.stage_1++;
      else if (team.current_stage === 2) by_stage.stage_2++;
      else if (team.current_stage === 3) by_stage.stage_3++;
    }
  }

  // Sort finishers by finished_at ASC (earliest first)
  finishedTeams.sort((a, b) => {
    return new Date(a.finished_at).getTime() - new Date(b.finished_at).getTime();
  });

  const finish_order: DashboardTeamFinish[] = finishedTeams.map((t, idx) => ({
    rank: idx + 1,
    team_id: t.team_id,
    team_name: t.team_name || null,
    route: t.route,
    finished_at: t.finished_at,
    finished_at_ist: toIST(t.finished_at),
  }));

  // Remedial count: COUNT DISTINCT team_id FROM remedial_assignments WHERE status='PENDING'
  const pendingTeamsSet = new Set((remedialsRes.data || []).map((r: any) => r.team_id));
  const remedial_count = pendingTeamsSet.size;

  // Anomaly flags & Card replacements counts
  const unresolved_anomalies = anomaliesRes.count ?? (anomaliesRes.data?.length || 0);
  const card_replacements_count = cardsRes.count ?? (cardsRes.data?.length || 0);

  // Recent completions formatted
  const recent_completions: DashboardCompletion[] = (completionsRes.data || []).map((c: any) => ({
    id: c.id,
    team_id: c.team_id,
    location_code: c.location_code,
    completion_type: c.completion_type,
    completed_at: c.completed_at,
    completed_at_ist: toIST(c.completed_at),
  }));

  // Recent failures formatted
  const recent_failures: DashboardFailure[] = (failuresRes.data || []).map((f: any) => ({
    id: f.id,
    team_id: f.team_id,
    location_code: f.location_code,
    attempt_number: f.attempt_number,
    created_at: f.created_at,
    created_at_ist: toIST(f.created_at),
  }));

  return {
    total_teams,
    by_route,
    by_stage,
    remedial_count,
    finished_count,
    unresolved_anomalies,
    card_replacements_count,
    finish_order,
    recent_completions,
    recent_failures,
    generated_at: now.toISOString(),
    generated_at_ist: toIST(now),
  };
}
