-- Migration: 017_final_completion_stage3_verification.sql
-- Description: Update record_final_completion RPC function to verify Stage 3 location completions
--              directly from location_completions (or existing stage_transitions) and insert the
--              Stage 3 transition record atomically upon recording final finish.
-- Requirements: FR-034, RULE-009, RULE-020, RULE-021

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
    v_stage3_complete BOOLEAN := false;
    v_route_stage RECORD;
    v_loc1_done BOOLEAN := false;
    v_loc2_done BOOLEAN := false;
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

    -- 3. Check if stage_transitions row already exists for stage_number=3 for this team
    SELECT EXISTS (
        SELECT 1 FROM stage_transitions
        WHERE team_id = p_team_id
          AND stage_number = 3
    ) INTO v_stage3_complete;

    -- If not already in stage_transitions, check if Stage 3 locations are complete
    IF NOT v_stage3_complete THEN
        IF v_team.current_stage >= 3 THEN
            SELECT location_1, location_2 INTO v_route_stage
            FROM route_stages
            WHERE route = v_team.route
              AND stage_number = 3;

            IF FOUND THEN
                SELECT EXISTS (
                    SELECT 1 FROM location_completions
                    WHERE team_id = p_team_id
                      AND location_code = v_route_stage.location_1
                      AND completion_type = 'NORMAL'
                ) INTO v_loc1_done;

                SELECT EXISTS (
                    SELECT 1 FROM location_completions
                    WHERE team_id = p_team_id
                      AND location_code = v_route_stage.location_2
                      AND completion_type = 'NORMAL'
                ) INTO v_loc2_done;

                IF v_loc1_done AND v_loc2_done THEN
                    v_stage3_complete := true;
                END IF;
            END IF;
        END IF;
    END IF;

    IF NOT v_stage3_complete THEN
        RAISE EXCEPTION 'Stage 3 is not complete. Team % must complete Stage 3 before final finish can be recorded.', p_team_id USING ERRCODE = 'P0008';
    END IF;

    -- 4. Server timestamp for stage transition & final completion
    v_finished_at := now();

    -- Ensure stage_transitions row exists for stage 3
    INSERT INTO stage_transitions (
        team_id,
        stage_number,
        operator_id,
        transitioned_at
    ) VALUES (
        p_team_id,
        3,
        p_operator_id,
        v_finished_at
    )
    ON CONFLICT (team_id, stage_number) DO NOTHING;

    -- Update teams.finished_at with server timestamp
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
