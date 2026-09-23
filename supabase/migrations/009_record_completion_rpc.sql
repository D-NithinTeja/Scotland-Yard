-- Migration: 009_record_completion_rpc.sql
-- Description: Create atomic record_location_completion RPC function
-- Task: TASK-023 (SLICE-004)
-- Requirements: FR-022, FR-027, FR-036, FR-039, FR-049, FR-053, FR-054, FR-055, FR-056, FR-058, RULE-005, RULE-006, RULE-007, RULE-012, RULE-016

CREATE OR REPLACE FUNCTION record_location_completion(
    p_team_id TEXT,
    p_location_code TEXT,
    p_completion_type TEXT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_existing RECORD;
    v_completion_id UUID;
    v_completed_at TIMESTAMPTZ;
    v_route_stage RECORD;
    v_stage_loc1_done BOOLEAN;
    v_stage_loc2_done BOOLEAN;
BEGIN
    -- 1. Validate completion_type argument
    IF p_completion_type NOT IN ('NORMAL', 'REMEDIAL') THEN
        RAISE EXCEPTION 'Invalid completion type: %. Must be NORMAL or REMEDIAL', p_completion_type USING ERRCODE = 'P0006';
    END IF;

    -- 2. SELECT FOR UPDATE on team row to prevent concurrent race conditions
    SELECT * INTO v_team
    FROM teams
    WHERE team_id = p_team_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Team % not found', p_team_id USING ERRCODE = 'P0002';
    END IF;

    IF v_team.finished_at IS NOT NULL THEN
        RAISE EXCEPTION 'Team % has already finished the event', p_team_id USING ERRCODE = 'P0003';
    END IF;

    -- 3. If NORMAL completion, check for existing NORMAL completion (idempotency check)
    IF p_completion_type = 'NORMAL' THEN
        SELECT id, completed_at INTO v_existing
        FROM location_completions
        WHERE team_id = p_team_id
          AND location_code = p_location_code
          AND completion_type = 'NORMAL';

        IF FOUND THEN
            -- Idempotent duplicate: return existing record without new audit log or updates
            RETURN jsonb_build_object(
                'completion_id', v_existing.id,
                'completed_at_utc', v_existing.completed_at,
                'completion_type', 'NORMAL',
                'was_duplicate', true
            );
        END IF;

        -- Verify this location belongs to current stage
        IF NOT EXISTS (
            SELECT 1 FROM route_stages
            WHERE route = v_team.route
              AND stage_number = v_team.current_stage
              AND (location_1 = p_location_code OR location_2 = p_location_code)
        ) THEN
            RAISE EXCEPTION 'Location % is not part of stage % for route %', p_location_code, v_team.current_stage, v_team.route USING ERRCODE = 'P0005';
        END IF;
    ELSIF p_completion_type = 'REMEDIAL' THEN
        -- Verify pending remedial assignment exists for this team and station
        IF NOT EXISTS (
            SELECT 1 FROM remedial_assignments
            WHERE team_id = p_team_id
              AND remedial_location = p_location_code
              AND status IN ('PENDING', 'FAILED_BACK_TO_QUEUE')
        ) THEN
            RAISE EXCEPTION 'No pending remedial assignment found for team % at %', p_team_id, p_location_code USING ERRCODE = 'P0004';
        END IF;
    END IF;

    -- 4. Insert into location_completions
    v_completed_at := now();
    INSERT INTO location_completions (
        team_id,
        location_code,
        completion_type,
        completed_at,
        operator_id
    ) VALUES (
        p_team_id,
        p_location_code,
        p_completion_type,
        v_completed_at,
        p_operator_id
    )
    RETURNING id INTO v_completion_id;

    -- 5. If REMEDIAL: update remedial_assignments to COMPLETED
    IF p_completion_type = 'REMEDIAL' THEN
        UPDATE remedial_assignments
        SET status = 'COMPLETED',
            completed_at = v_completed_at,
            completed_by = p_operator_id
        WHERE team_id = p_team_id
          AND remedial_location = p_location_code
          AND status IN ('PENDING', 'FAILED_BACK_TO_QUEUE');
    END IF;

    -- 6. If NORMAL: Check if both stage locations now have NORMAL completions
    IF p_completion_type = 'NORMAL' AND v_team.current_stage < 3 THEN
        SELECT location_1, location_2 INTO v_route_stage
        FROM route_stages
        WHERE route = v_team.route
          AND stage_number = v_team.current_stage;

        IF FOUND THEN
            SELECT EXISTS (
                SELECT 1 FROM location_completions
                WHERE team_id = p_team_id
                  AND location_code = v_route_stage.location_1
                  AND completion_type = 'NORMAL'
            ) INTO v_stage_loc1_done;

            SELECT EXISTS (
                SELECT 1 FROM location_completions
                WHERE team_id = p_team_id
                  AND location_code = v_route_stage.location_2
                  AND completion_type = 'NORMAL'
            ) INTO v_stage_loc2_done;

            -- Both stage locations are NORMAL complete -> increment current_stage
            IF v_stage_loc1_done AND v_stage_loc2_done THEN
                UPDATE teams
                SET current_stage = current_stage + 1,
                    updated_at = v_completed_at
                WHERE team_id = p_team_id;
            END IF;
        END IF;
    END IF;

    -- 7. Insert audit_log entry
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
        'LOCATION_COMPLETION',
        p_team_id,
        p_location_code,
        jsonb_build_object(
            'completion_id', v_completion_id,
            'completion_type', p_completion_type,
            'completed_at', v_completed_at
        ),
        jsonb_build_object(
            'completion_type', p_completion_type,
            'is_remedial', (p_completion_type = 'REMEDIAL')
        ),
        v_completed_at
    );

    RETURN jsonb_build_object(
        'completion_id', v_completion_id,
        'completed_at_utc', v_completed_at,
        'completion_type', p_completion_type,
        'was_duplicate', false
    );
END;
$$;
