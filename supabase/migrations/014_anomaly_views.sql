-- Migration: 014_anomaly_views.sql
-- Description: Create 7 PostgreSQL views for detecting operational anomalies
-- Task: TASK-040 (SLICE-007)

-- 1. Completion without PASS game attempt
CREATE OR REPLACE VIEW v_anomaly_completion_without_attempt AS
SELECT
    lc.id AS completion_id,
    lc.team_id,
    lc.location_code,
    'COMPLETION_WITHOUT_ATTEMPT' AS anomaly_type,
    'Team ' || lc.team_id || ' has completion at ' || lc.location_code || ' without a recorded PASS attempt' AS description
FROM location_completions lc
LEFT JOIN game_attempts ga
    ON lc.team_id = ga.team_id
    AND lc.location_code = ga.location_code
    AND ga.result = 'PASS'
WHERE ga.id IS NULL;

-- 2. Remedial completion without remedial assignment record
CREATE OR REPLACE VIEW v_anomaly_remedial_without_assignment AS
SELECT
    lc.id AS completion_id,
    lc.team_id,
    lc.location_code,
    'REMEDIAL_WITHOUT_ASSIGNMENT' AS anomaly_type,
    'Team ' || lc.team_id || ' has remedial completion at ' || lc.location_code || ' without a remedial assignment record' AS description
FROM location_completions lc
LEFT JOIN remedial_assignments ra
    ON lc.team_id = ra.team_id
    AND lc.location_code = ra.remedial_location
WHERE lc.completion_type = 'REMEDIAL'
  AND ra.id IS NULL;

-- View: route_locations maps route_stages (location_1, location_2) to single location rows
CREATE OR REPLACE VIEW route_locations AS
SELECT route, stage_number, location_1 AS location_code FROM route_stages
UNION ALL
SELECT route, stage_number, location_2 AS location_code FROM route_stages;

-- 3. Premature stage transition without normal stage completions
CREATE OR REPLACE VIEW v_anomaly_premature_stage_transition AS
SELECT
    st.id AS transition_id,
    st.team_id,
    st.stage_number,
    'PREMATURE_STAGE_TRANSITION' AS anomaly_type,
    'Stage ' || st.stage_number || ' release recorded for Team ' || st.team_id || ' before required stage locations were normally completed' AS description
FROM stage_transitions st
JOIN teams t ON st.team_id = t.team_id
JOIN route_locations rl ON t.route = rl.route AND rl.stage_number = st.stage_number
LEFT JOIN location_completions lc
    ON lc.team_id = st.team_id
    AND lc.location_code = rl.location_code
    AND lc.completion_type = 'NORMAL'
    AND lc.completed_at <= st.transitioned_at
WHERE lc.id IS NULL
GROUP BY st.id, st.team_id, st.stage_number;

-- 4. Premature final completion without Stage 3 transition
CREATE OR REPLACE VIEW v_anomaly_premature_final_completion AS
SELECT
    t.team_id,
    'PREMATURE_FINAL_COMPLETION' AS anomaly_type,
    'Team ' || t.team_id || ' has finished_at recorded but missing Stage 3 release record' AS description
FROM teams t
LEFT JOIN stage_transitions st
    ON t.team_id = st.team_id
    AND st.stage_number = 3
WHERE t.finished_at IS NOT NULL
  AND st.id IS NULL;

-- 5. Simultaneous conflicting activity at different locations (< 5 mins)
CREATE OR REPLACE VIEW v_anomaly_simultaneous_conflicting_activity AS
SELECT
    g1.team_id,
    'SIMULTANEOUS_CONFLICTING_ACTIVITY' AS anomaly_type,
    'Team ' || g1.team_id || ' recorded activity at ' || g1.location_code || ' and ' || g2.location_code || ' within 5 minutes' AS description
FROM game_attempts g1
JOIN game_attempts g2
    ON g1.team_id = g2.team_id
    AND g1.location_code <> g2.location_code
    AND g1.id < g2.id
    AND abs(extract(epoch from (g1.created_at - g2.created_at))) <= 300
GROUP BY g1.team_id, g1.location_code, g2.location_code;

-- 6. Duplicate normal completions
CREATE OR REPLACE VIEW v_anomaly_duplicate_completion AS
SELECT
    team_id,
    location_code,
    'DUPLICATE_COMPLETION' AS anomaly_type,
    'Team ' || team_id || ' has multiple normal completions at ' || location_code AS description
FROM location_completions
WHERE completion_type = 'NORMAL'
GROUP BY team_id, location_code
HAVING COUNT(*) > 1;

-- 7. Repeated manual overrides (> 3 overrides on same team)
CREATE OR REPLACE VIEW v_anomaly_repeated_overrides AS
SELECT
    team_id,
    'REPEATED_OVERRIDES' AS anomaly_type,
    'Team ' || team_id || ' has received ' || COUNT(*) || ' manual administrative overrides' AS description
FROM audit_log
WHERE action LIKE 'ADMIN_OVERRIDE%' AND team_id IS NOT NULL
GROUP BY team_id
HAVING COUNT(*) > 3;
