-- Migration: 016_operator_station_switching.sql
-- Description: Allow location operators to update their own assigned station in user_profiles.
-- Supports dynamic station switching across assigned volunteer duties.

CREATE POLICY "location_operator_update_own_station" ON user_profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid() AND auth_role() = 'location_operator')
    WITH CHECK (id = auth.uid() AND auth_role() = 'location_operator');
