import { ROUTE_STAGE_LOCATIONS } from "@/lib/teams/getTeamStatus";

export interface DetectedAnomaly {
  team_id: string;
  anomaly_type:
    | "COMPLETION_WITHOUT_ATTEMPT"
    | "REMEDIAL_WITHOUT_ASSIGNMENT"
    | "PREMATURE_STAGE_TRANSITION"
    | "PREMATURE_FINAL_COMPLETION"
    | "SIMULTANEOUS_CONFLICTING_ACTIVITY"
    | "DUPLICATE_COMPLETION"
    | "REPEATED_OVERRIDES";
  description: string;
}

export interface DetectAnomaliesResult {
  detected_count: number;
  new_flags_count: number;
  new_flags: Array<{
    id: string;
    team_id: string;
    anomaly_type: string;
    description: string;
    detected_at: string;
  }>;
}

/**
 * Executes all 7 operational anomaly detection checks against event data.
 * Automatically de-duplicates against existing unresolved anomaly_flags.
 *
 * Requirements satisfied:
 *   - FR-043: 7 anomaly types detected and surfaced
 *   - FR-044: Review notification only; no automated disqualification
 */
export async function detectAnomalies(supabase: any): Promise<DetectAnomaliesResult> {
  const detectedList: DetectedAnomaly[] = [];

  // Run detection checks in parallel
  const [
    completionsRes,
    attemptsRes,
    remedialsRes,
    transitionsRes,
    teamsRes,
    auditRes,
    routeLocationsRes,
  ] = await Promise.all([
    supabase.from("location_completions").select("id, team_id, location_code, completion_type, completed_at"),
    supabase.from("game_attempts").select("id, team_id, location_code, result, created_at"),
    supabase.from("remedial_assignments").select("id, team_id, remedial_location, status"),
    supabase.from("stage_transitions").select("id, team_id, stage_number, transitioned_at"),
    supabase.from("teams").select("team_id, route, current_stage, finished_at"),
    supabase.from("audit_log").select("id, team_id, action, created_at"),
    supabase.from("route_locations").select("route, stage_number, location_code"),
  ]);

  const completions = completionsRes.data || [];
  const attempts = attemptsRes.data || [];
  const remedials = remedialsRes.data || [];
  const transitions = transitionsRes.data || [];
  const teams = teamsRes.data || [];
  const auditLogs = auditRes.data || [];
  let routeLocations = routeLocationsRes.data || [];
  if (routeLocations.length === 0) {
    for (const [route, stages] of Object.entries(ROUTE_STAGE_LOCATIONS)) {
      for (const [stageStr, locs] of Object.entries(stages)) {
        const stageNum = Number(stageStr);
        for (const loc of locs) {
          routeLocations.push({
            route,
            stage_number: stageNum,
            location_code: loc,
          });
        }
      }
    }
  }

  // 1. COMPLETION_WITHOUT_ATTEMPT: completion with no PASS game_attempt
  const passSet = new Set(
    attempts
      .filter((a: any) => a.result === "PASS")
      .map((a: any) => `${a.team_id}::${a.location_code}`)
  );

  for (const c of completions) {
    const key = `${c.team_id}::${c.location_code}`;
    if (!passSet.has(key)) {
      detectedList.push({
        team_id: c.team_id,
        anomaly_type: "COMPLETION_WITHOUT_ATTEMPT",
        description: `Team ${c.team_id} has completion recorded at ${c.location_code} without any PASS game attempt`,
      });
    }
  }

  // 2. REMEDIAL_WITHOUT_ASSIGNMENT: remedial completion with no remedial assignment
  const remedialAssignmentSet = new Set(
    remedials.map((r: any) => `${r.team_id}::${r.remedial_location}`)
  );

  for (const c of completions) {
    if (c.completion_type === "REMEDIAL") {
      const key = `${c.team_id}::${c.location_code}`;
      if (!remedialAssignmentSet.has(key)) {
        detectedList.push({
          team_id: c.team_id,
          anomaly_type: "REMEDIAL_WITHOUT_ASSIGNMENT",
          description: `Team ${c.team_id} completed remedial task at ${c.location_code} without an assigned remedial record`,
        });
      }
    }
  }

  // 3. PREMATURE_STAGE_TRANSITION: stage transition where required locations not complete
  const normalCompletionsMap = new Map<string, Date>();
  for (const c of completions) {
    if (c.completion_type === "NORMAL") {
      normalCompletionsMap.set(`${c.team_id}::${c.location_code}`, new Date(c.completed_at));
    }
  }

  const teamRouteMap = new Map(teams.map((t: any) => [t.team_id, t.route]));

  for (const tr of transitions) {
    const route = teamRouteMap.get(tr.team_id);
    if (!route) continue;

    const requiredLocs = routeLocations
      .filter((rl: any) => rl.route === route && rl.stage_number === tr.stage_number)
      .map((rl: any) => rl.location_code);

    const transitionTime = new Date(tr.transitioned_at).getTime();
    let hasPremature = false;

    for (const loc of requiredLocs) {
      const compDate = normalCompletionsMap.get(`${tr.team_id}::${loc}`);
      // Missing completion or completion occurred after transition time
      if (!compDate || compDate.getTime() > transitionTime) {
        hasPremature = true;
        break;
      }
    }

    if (hasPremature) {
      detectedList.push({
        team_id: tr.team_id,
        anomaly_type: "PREMATURE_STAGE_TRANSITION",
        description: `Stage ${tr.stage_number} transition recorded for Team ${tr.team_id} before all required stage locations were completed`,
      });
    }
  }

  // 4. PREMATURE_FINAL_COMPLETION: finished_at is set but no stage 3 transition
  const stage3Teams = new Set(
    transitions.filter((t: any) => t.stage_number === 3).map((t: any) => t.team_id)
  );

  for (const team of teams) {
    if (team.finished_at && !stage3Teams.has(team.team_id)) {
      detectedList.push({
        team_id: team.team_id,
        anomaly_type: "PREMATURE_FINAL_COMPLETION",
        description: `Team ${team.team_id} has official finished_at set without a Stage 3 release record`,
      });
    }
  }

  // 5. SIMULTANEOUS_CONFLICTING_ACTIVITY: same team at 2 different stations within 5 mins (300s)
  const attemptsByTeam = new Map<string, any[]>();
  for (const att of attempts) {
    if (!attemptsByTeam.has(att.team_id)) {
      attemptsByTeam.set(att.team_id, []);
    }
    attemptsByTeam.get(att.team_id)!.push(att);
  }

  for (const [team_id, teamAttempts] of attemptsByTeam.entries()) {
    teamAttempts.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    for (let i = 0; i < teamAttempts.length - 1; i++) {
      const a1 = teamAttempts[i];
      const a2 = teamAttempts[i + 1];
      if (a1.location_code !== a2.location_code) {
        const diffSeconds = Math.abs(
          (new Date(a2.created_at).getTime() - new Date(a1.created_at).getTime()) / 1000
        );
        if (diffSeconds <= 300) {
          detectedList.push({
            team_id,
            anomaly_type: "SIMULTANEOUS_CONFLICTING_ACTIVITY",
            description: `Team ${team_id} recorded attempts at station ${a1.location_code} and station ${a2.location_code} within ${Math.round(diffSeconds)} seconds`,
          });
          break; // Flag once per team
        }
      }
    }
  }

  // 6. DUPLICATE_COMPLETION: multiple normal completions at same location
  const normalCounts = new Map<string, number>();
  for (const c of completions) {
    if (c.completion_type === "NORMAL") {
      const key = `${c.team_id}::${c.location_code}`;
      normalCounts.set(key, (normalCounts.get(key) || 0) + 1);
    }
  }

  for (const [key, count] of normalCounts.entries()) {
    if (count > 1) {
      const [team_id, location_code] = key.split("::");
      detectedList.push({
        team_id,
        anomaly_type: "DUPLICATE_COMPLETION",
        description: `Team ${team_id} has ${count} duplicate normal completions recorded at station ${location_code}`,
      });
    }
  }

  // 7. REPEATED_OVERRIDES: team with > 3 admin overrides in audit_log
  const overrideCounts = new Map<string, number>();
  for (const log of auditLogs) {
    if (log.action?.startsWith("ADMIN_OVERRIDE") && log.team_id) {
      overrideCounts.set(log.team_id, (overrideCounts.get(log.team_id) || 0) + 1);
    }
  }

  for (const [team_id, count] of overrideCounts.entries()) {
    if (count > 3) {
      detectedList.push({
        team_id,
        anomaly_type: "REPEATED_OVERRIDES",
        description: `Team ${team_id} has been subjected to ${count} manual administrative overrides`,
      });
    }
  }

  // 8. Filter against existing unresolved flags
  const { data: existingFlags } = await supabase
    .from("anomaly_flags")
    .select("team_id, anomaly_type")
    .eq("resolved", false);

  const existingUnresolvedSet = new Set(
    (existingFlags || []).map((f: any) => `${f.team_id}::${f.anomaly_type}`)
  );

  const toInsert = detectedList.filter(
    (d) => !existingUnresolvedSet.has(`${d.team_id}::${d.anomaly_type}`)
  );

  let insertedRows: any[] = [];
  if (toInsert.length > 0) {
    const { data: inserted, error: insertErr } = await supabase
      .from("anomaly_flags")
      .insert(
        toInsert.map((item) => ({
          team_id: item.team_id,
          anomaly_type: item.anomaly_type,
          description: item.description,
          resolved: false,
        }))
      )
      .select("id, team_id, anomaly_type, description, detected_at");

    if (!insertErr && inserted) {
      insertedRows = inserted;
    }
  }

  return {
    detected_count: detectedList.length,
    new_flags_count: insertedRows.length,
    new_flags: insertedRows,
  };
}
