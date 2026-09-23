-- Migration: 010_release_stage_rpc.sql
-- Description: Create atomic release_stage RPC function
-- Task: TASK-029 (SLICE-005)
-- Requirements: FR-030, FR-032, FR-036, FR-039, FR-053, FR-057, FR-058, NFR-009, RULE-007, RULE-008

CREATE OR REPLACE FUNCTION release_stage(
    p_team_id TEXT,
    p_stage_number INT,
    p_operator_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_team RECORD;
    v_existing RECORD;
    v_transition_id UUID;
    v_transitioned_at TIMESTAMPTZ;
    v_route_stage RECORD;
    v_loc1_done BOOLEAN;
    v_loc2_done BOOLEAN;
BEGIN
    -- 1. Validate stage_number
    IF p_stage_number < 1 OR p_stage_number > 3 THEN
        RAISE EXCEPTION 'Invalid stage number: %. Must be between 1 and 3', p_stage_number USING ERRCODE = 'P0006';
    END IF;

    -- 2. SELECT FOR UPDATE on team row to prevent concurrent releases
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

    -- 3. Check if stage transition already exists (Idempotency)
    SELECT id, transitioned_at INTO v_existing
    FROM stage_transitions
    WHERE team_id = p_team_id
      AND stage_number = p_stage_number;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'transition_id', v_existing.id,
            'stage_number', p_stage_number,
            'transitioned_at_utc', v_existing.transitioned_at,
            'already_released', true
        );
    END IF;

    -- 4. Look up both location codes for route + stage_number from route_stages
    SELECT location_1, location_2 INTO v_route_stage
    FROM route_stages
    WHERE route = v_team.route
      AND stage_number = p_stage_number;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Route stage config not found for route % and stage %', v_team.route, p_stage_number USING ERRCODE = 'P0005';
    END IF;

    -- 5. Verify BOTH location codes have NORMAL location_completions for this team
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

    IF NOT (v_loc1_done AND v_loc2_done) THEN
        RAISE EXCEPTION 'Stage % locations incomplete. Both locations must have NORMAL completion records before stage can be released.', p_stage_number USING ERRCODE = 'P0007';
    END IF;

    -- 6. Insert into stage_transitions ON CONFLICT DO NOTHING
    v_transitioned_at := now();
    INSERT INTO stage_transitions (
        team_id,
        stage_number,
        operator_id,
        transitioned_at
    ) VALUES (
        p_team_id,
        p_stage_number,
        p_operator_id,
        v_transitioned_at
    )
    ON CONFLICT (team_id, stage_number) DO NOTHING
    RETURNING id INTO v_transition_id;

    -- Handle case where concurrent call managed to insert just before
    IF v_transition_id IS NULL THEN
        SELECT id, transitioned_at INTO v_existing
        FROM stage_transitions
        WHERE team_id = p_team_id
          AND stage_number = p_stage_number;

        RETURN jsonb_build_object(
            'transition_id', v_existing.id,
            'stage_number', p_stage_number,
            'transitioned_at_utc', v_existing.transitioned_at,
            'already_released', true
        );
    END IF;

    -- 7. Update teams.current_stage += 1 (if stage_number < 3)
    IF p_stage_number < 3 THEN
        UPDATE teams
        SET current_stage = GREATEST(current_stage, p_stage_number + 1),
            updated_at = v_transitioned_at
        WHERE team_id = p_team_id;
    END IF;

    -- 8. Insert audit_log: action='STAGE_RELEASED'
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
        'STAGE_RELEASED',
        p_team_id,
        NULL,
        jsonb_build_object(
            'transition_id', v_transition_id,
            'stage_number', p_stage_number,
            'transitioned_at', v_transitioned_at
        ),
        jsonb_build_object(
            'stage_number', p_stage_number,
            'route', v_team.route
        ),
        v_transitioned_at
    );

    RETURN jsonb_build_object(
        'transition_id', v_transition_id,
        'stage_number', p_stage_number,
        'transitioned_at_utc', v_transitioned_at,
        'already_released', false
    );
END;
$$;
