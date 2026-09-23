-- Migration: 012_record_final_completion_rpc.sql
-- Description: Create atomic record_final_completion RPC function
-- Task: TASK-033 (SLICE-005)
-- Requirements: FR-034, FR-036, FR-053, FR-058, RULE-009, RULE-020, RULE-021

CREATE OR REPLACE FUNCTION record_final_completion(
    p_team_id TEXT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_stage3_complete BOOLEAN;
    v_finished_at TIMESTAMPTZ;
BEGIN
    -- 1. SELECT FOR UPDATE on team row to prevent concurrent race conditions
    SELECT * INTO v_team
    FROM teams
    WHERE team_id = p_team_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team % not found', p_team_id USING ERRCODE = 'P0002';
    END IF;

    -- 2. Idempotency: If finished_at already set, return existing timestamp without duplicating audit log
    IF v_team.finished_at IS NOT NULL THEN
        RETURN jsonb_build_object(
            'team_id', p_team_id,
            'finished_at_utc', v_team.finished_at,
            'is_new', false
        );
    END IF;

    -- 3. Verify stage_transitions row exists for stage_number=3 for this team
    SELECT EXISTS (
        SELECT 1 FROM stage_transitions
        WHERE team_id = p_team_id
          AND stage_number = 3
    ) INTO v_stage3_complete;

    IF NOT v_stage3_complete THEN
        RAISE EXCEPTION 'Stage 3 is not complete. Team % must complete and have Stage 3 released before recording final completion.', p_team_id USING ERRCODE = 'P0008';
    END IF;

    -- 4. Update teams.finished_at with server timestamp
    v_finished_at := now();

    UPDATE teams
    SET finished_at = v_finished_at,
        updated_at = v_finished_at
    WHERE team_id = p_team_id
      AND finished_at IS NULL;

    -- 5. Insert audit_log: action='FINAL_COMPLETION'
    INSERT INTO audit_log (
        actor_id,
        action,
        team_id,
        location_code,
        new_state,
        metadata,
        created_at
    ) VALUES (
        p_operator_id,
        'FINAL_COMPLETION',
        p_team_id,
        NULL,
        jsonb_build_object(
            'finished_at', v_finished_at
        ),
        jsonb_build_object(
            'route', v_team.route,
            'final_stage', 3
        ),
        v_finished_at
    );

    RETURN jsonb_build_object(
        'team_id', p_team_id,
        'finished_at_utc', v_finished_at,
        'is_new', true
    );
END;
$$;
