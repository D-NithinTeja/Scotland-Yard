# Scotland Yard Operations Platform — Setup & E2E Testing Guide

---

## 0. Official Route Clarification

> [!IMPORTANT]
> **What are the official routes?**
> The application strictly uses **`WHITE`**, **`MILK`**, and **`DARK`** (a chocolate theme).
> It does **NOT** use Red/Green or Red/Dark.
>
> The database constraints (`chk_route_stages_route`, `chk_teams_route`, `chk_remedial_mappings_route`) enforce that routes must be one of: `'WHITE'`, `'MILK'`, or `'DARK'`.

### Route Station Progressions:

- **`WHITE` Route**:
  - **Stage 1**: `A1` (STEP) + `A2` (SAC)
  - **Stage 2**: `B1` (LHC-D) + `B2` (New Sports Complex)
  - **Stage 3**: `C1` (CSE Dept) + `C2` (SJA)
- **`MILK` Route**:
  - **Stage 1**: `B1` (LHC-D) + `B2` (New Sports Complex)
  - **Stage 2**: `C1` (CSE Dept) + `C2` (SJA)
  - **Stage 3**: `A1` (STEP) + `A2` (SAC)
- **`DARK` Route**:
  - **Stage 1**: `C1` (CSE Dept) + `C2` (SJA)
  - **Stage 2**: `A1` (STEP) + `A2` (SAC)
  - **Stage 3**: `B1` (LHC-D) + `B2` (New Sports Complex)

---

## 1. Prerequisites

1. **Node.js**: v18.17+ or v20+ installed.
2. **Supabase Account / Project**:
   - A free Supabase cloud project ([supabase.com](https://supabase.com)) OR local Supabase CLI (`npx supabase start`).
3. **Repository Dependencies**: Installed via `npm install`.

---

## 2. Step-by-Step Setup Instructions

### Step 2.1: Configure Environment Variables

Copy `.env.example` to `.env.local` in the project root:

```powershell
cp .env.example .env.local
```

Open `.env.local` and paste your Supabase Project credentials:

- In the Supabase Dashboard, go to **Project Settings > API**.
- Populate the keys:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-public-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key>
```

---

### Step 2.2: Apply Database Migrations & Base Data (Clean Slate)

You have two simple options to initialize or reset your database:

#### Option A: 1-Click Master SQL Script (Recommended)
Open the **Supabase Dashboard > SQL Editor**, paste the entire contents of [`supabase/reset_and_seed.sql`](file:///c:/Users/Nithin%20Teja/repo/Scotland-Yard/supabase/reset_and_seed.sql), and click **Run**.

This will automatically:
- Drop any existing tables/views/functions in clean order.
- Recreate all 12 tables, indexes, constraints, and auto-updating triggers.
- Configure all RLS security policies for `super_admin`, `pavilion_operator`, and `location_operator`.
- Install atomic RPC functions (`record_location_completion`, `release_stage`, `record_final_completion`) and anomaly views.
- Seed the 6 physical stations (`A1`–`C2`), 3 routes (`WHITE`, `MILK`, `DARK`), and 12 deterministic remedial mappings.

#### Option B: CLI Operational Reset
If your schema is already created and you want to wipe all operational event data (teams, attempts, completions, audit logs, flags) and re-seed base configuration:

```powershell
# Reset all operational data & re-verify base config
npm run db:reset

# Or reset operational data AND seed 4 demo test teams
npm run db:reset:demo
```

---

### Step 2.3: Bulk Import Teams (50 Test Teams CSV)

We provide a pre-generated test dataset containing **50 teams** equally distributed across routes:
- **`WHITE` Route (17 teams)**: `W001` .. `W017`
- **`MILK` Route (17 teams)**: `M001` .. `M017`
- **`DARK` Route (16 teams)**: `D001` .. `D016`

Files available in repository:
- [`sample_teams_50.csv`](file:///c:/Users/Nithin%20Teja/repo/Scotland-Yard/sample_teams_50.csv)
- [`public/sample_teams_50.csv`](file:///c:/Users/Nithin%20Teja/repo/Scotland-Yard/public/sample_teams_50.csv)

**How to Import via Admin Panel:**
1. Log in as Super Admin (`http://localhost:3000/login`).
2. Go to **Team Management** (`/admin/teams`).
3. Click **Import CSV** and select [`sample_teams_50.csv`](file:///c:/Users/Nithin%20Teja/repo/Scotland-Yard/sample_teams_50.csv).
4. Click **Upload & Import Teams**. All 50 teams will be validated and imported atomically.

---

### Step 2.4: Create Staff User Accounts

1. Go to **Supabase Dashboard > Authentication > Users**.
2. Click **Add User > Create User** for each role:
   - `admin@scotlandyard.com` (Password: `AdminPass123!`)
   - `pavilion@scotlandyard.com` (Password: `PavilionPass123!`)
   - `operator@scotlandyard.com` (Password: `OperatorPass123!`)
3. Note the generated UUID for each user from the Supabase Users table.
4. Run the following SQL snippet in the SQL Editor to assign their roles:

```sql
-- Replace the UUIDs below with the actual UUIDs from auth.users:

-- 1. Super Admin
INSERT INTO user_profiles (id, role, assigned_station)
VALUES ('<ADMIN_USER_UUID>', 'super_admin', NULL)
ON CONFLICT (id) DO UPDATE SET role = 'super_admin';

-- 2. Pavilion Operator
INSERT INTO user_profiles (id, role, assigned_station)
VALUES ('<PAVILION_USER_UUID>', 'pavilion_operator', NULL)
ON CONFLICT (id) DO UPDATE SET role = 'pavilion_operator';

-- 3. Location Operator (Station is optional; operators can switch anytime from the UI)
INSERT INTO user_profiles (id, role, assigned_station)
VALUES ('<OPERATOR_USER_UUID>', 'location_operator', 'B1')
ON CONFLICT (id) DO UPDATE SET role = 'location_operator';
```

> [!NOTE]
> Location Operators do **not** require manual station assignment during registration. Volunteers can dynamically switch between any of the 6 game stations directly from the UI using the **Switch** button.


---

### Step 2.6: Start the Development Server

Run the local Next.js dev server:

```powershell
npm run dev
```

Visit **`http://localhost:3000`** in your browser.

---

## 3. End-to-End (E2E) Testing Checklist

Execute these 9 scenarios to verify every edge case, UI state, operator action, and database rule.

---

### Scenario 1: Happy Path — Location Gameplay to Stage Release (RULE-001, RULE-002, RULE-010)

**Goal**: Verify normal game flow, prominent active station display, team identity (Team ID + Team Name), single-action PASS, sticker prompt, and pavilion stage release.

1. **Log in as Location Operator**:
   - Go to `http://localhost:3000/login`.
   - Log in with `operator@scotlandyard.com`.
   - Observe redirect to `/location`.
   - **Verification**:
     - The top banner displays the active station prominently:
       `Your Assigned Station`
       `A1 — STEP`
     - Beside the station name is a prominent **"Switch Station"** button.
2. **Lookup Team**:
   - Enter `W001` in the team ID input.
   - Press **Enter** or click **CHECK TEAM**.
   - **Verification**:
     - Button immediately enters a loading state (`CHECKING TEAM…` with spinner).
     - Duplicate submissions are prevented while in flight.
     - You are navigated to `/location/team/W001`.
     - **Verification**:
       - Status Badge displays **`AUTHORIZED`** in green.
       - Team ID `W001` is shown along with human-readable Team Name **`Baker Street Irregulars`**.
       - Route: `WHITE`, Stage: `1`.
       - All 3 participants are listed for physical presence verification.
       - Large, high-contrast **START GAME** button is enabled.
3. **Play Game & Record Single-Action PASS**:
   - Click **START GAME**.
   - You are at `/location/team/W001/game`.
   - Both Team ID `W001` and Team Name `Baker Street Irregulars` are shown.
   - Two large, single-action decision buttons are displayed: **✓ PASS** and **✗ FAIL**.
   - Click **✓ PASS** (or press Enter).
   - **Verification**:
     - Button enters loading state immediately (`Recording PASS…` with spinner).
     - Navigates immediately upon server confirmation to `/location/team/W001/pass-confirm?type=NORMAL`.
     - Official server timestamp in IST is displayed.
     - Instructions prompt: _"Instruct team to affix the Station A1 sticker to slot A1 on their physical clue card."_
     - Click **DONE** (or press Enter) -> button shows `FINISHING…` and returns to `/location`.
4. **Complete Second Station in Stage 1 (`A2`)**:
   - Use the **"Switch Station"** button on `/location` to switch from `A1` to `A2` (SAC).
   - Check in `W001` at `A2` and record **✓ PASS**.
   - Both locations for Stage 1 (`A1` and `A2`) are now complete in `location_completions`.
5. **Pavilion Stage Release**:
   - Log in as `pavilion@scotlandyard.com`.
   - Go to `http://localhost:3000/pavilion/team/W001`.
   - **Verification**:
     - `A1` and `A2` badges show green **Completed (NORMAL)** with timestamps.
     - Button **RELEASE STAGE 2** is active.
   - Click **RELEASE STAGE 2**.
   - Confirmation dialog appears; click **Confirm Release**.
   - **Verification**:
     - `current_stage` transitions to `2`.
     - A row is inserted in `stage_transitions` with `stage_number = 2`.
     - Switching back to an `A1` operator view and scanning `W001` now shows **`NOT_AUTHORIZED`** with reason `WRONG_STAGE` (since Stage 2 for WHITE route is `B1 + B2`).

---

### Scenario 2: Operator Dynamic Station Switching (Multi-Station Deployment)

**Goal**: Verify that operators can switch between authorized stations on the fly, immediately updating active station state, DB assignment, and RLS write permissions.

1. **Access Station Switcher**:
   - Log in as `operator@scotlandyard.com`.
   - On `/location`, locate the active station card (`A1 — STEP`).
   - Click **"Switch Station"**.
2. **Select New Station**:
   - The station selection modal opens displaying all 6 stations:
     - `A1: STEP` (currently active, marked with checkmark and `CURRENT` badge)
     - `A2: Student Activity Centre (SAC)`
     - `B1: LHC-D`
     - `B2: New Sports Complex`
     - `C1: CSE Department`
     - `C2: Silver Jubilee Auditorium (SJA)`
   - Click **`B1` (LHC-D)**.
3. **Verification**:
   - Selected station shows loading spinner; modal closes automatically upon success.
   - Active station banner updates immediately to **`B1 — LHC-D`**.
   - Database check: `user_profiles.assigned_station` for this user is updated to `'B1'`.
   - Database check: `audit_log` records a `STATION_SWITCH` event with actor ID and previous/new station codes.
   - All subsequent check-ins and attempt submissions are scoped to `B1` without requiring page reloads or re-authentication.
4. **Header Navigation Switcher**:
   - Look up team `W001` to view `/location/team/W001`.
   - Observe the compact station switcher badge in the top navigation bar (`Station B1 — LHC-D` + `Switch Station` button).
   - Click `Switch Station` directly from the header to change active station without navigating away.

---

### Scenario 3: Single-Action FAIL & Stage 1 Re-Queue (RULE-004)

**Goal**: Verify that the operator records a failure in a single action (no 3 manual clicks), Stage 1 has NO remedial stations, and teams failing are directed to re-queue.

1. **Log in as Station A1 Operator**:
   - Switch active station to `A1`.
   - Look up team `W002` (`Baskerville Hounds`).
   - Click **START GAME**.
2. **Record Single-Action FAIL**:
   - In `/location/team/W002/game`, click **✗ FAIL** (or press Enter).
   - **Verification**:
     - Button enters loading state immediately (`Recording FAIL…` with spinner).
     - Both buttons are disabled against double-clicks.
     - The backend automatically logs the complete attempt quota in `game_attempts`.
     - The user is automatically redirected to `/location/team/W002/stage1-fail`.
3. **Verification on Failure Screen**:
   - Screen displays:
     - Header: `ATTEMPTS EXHAUSTED — A1 (STEP) remains incomplete.`
     - Team ID: `W002` and Team Name: `Baskerville Hounds`.
     - Alert: `Stage 1 Re-Queue Notice (RULE-013 / RULE-014)`
     - Message: `Team may re-queue here or attempt other Stage 1 location.`
     - Notice: `No remedial assignments are issued during Stage 1.`
   - Database check: `remedial_assignments` has status `FAILED_BACK_TO_QUEUE` (or no pending remedial).
4. **Re-Queued Team Returns**:
   - Click **DONE** to return to `/location`.
   - When the team reaches the front of the queue, check in `W002` again at station `A1`.
   - Click **START GAME**.
   - **Verification**:
     - Visit attempt window is refreshed; the team can play again.
     - Recording `PASS` clears the failure and records the normal completion.

---

### Scenario 4: Single-Action FAIL & Stage 2/3 Remedial Challenge (RULE-005, RULE-006, RULE-007)

**Goal**: Verify single-action FAIL at Stage 2/3, automatic deterministic remedial mapping, amber remedial check-in, and remedial completion.

1. **Stage 2 Team Check-In**:
   - Team `W003` (`Scandal in Bohemia`) is in Stage 2 (`B1 + B2`).
   - Switch active station to `B1`.
   - Look up `W003` -> Status badge shows **`AUTHORIZED`**.
   - Click **START GAME**.
2. **Record Single-Action FAIL**:
   - Click **✗ FAIL**.
   - **Verification**:
     - In one click, the failure is recorded.
     - User is immediately redirected to `/location/team/W003/remedial-assign`.
3. **Verification on Remedial Assignment Screen**:
   - Team ID: `W003` and Team Name: `Scandal in Bohemia`.
   - Displays designated remedial station from `remedial_mappings` (e.g. `C1` or `A2` based on route mapping).
   - Instructions prompt volunteer to direct team to the remedial station.
   - Database check: `remedial_assignments` contains a row with `status = 'PENDING'`.
4. **Team Visits Remedial Station**:
   - Use the **Station Switcher** to switch active station to the assigned remedial station (e.g. `C1`).
   - Look up `W003`.
   - **Verification**:
     - Status Badge displays **`AUTHORIZED_AS_REMEDIAL`** in amber.
     - Diagnostic banner: _"Authorized for remedial task (failed at B1)"_.
   - Click **START GAME**.
   - Click **✓ PASS**.
   - **Verification**:
     - Completion is recorded as `REMEDIAL`.
     - `remedial_assignments.status` updates to `COMPLETED`.
     - Team is now cleared to return and complete their Stage 2 requirements.

---

### Scenario 5: Accidental Action Override & Undo (Audit-Preserving Recovery)

**Goal**: Verify that operators can easily revert an accidental PASS or FAIL without touching the database, while preserving an immutable audit trail.

1. **Accidental PASS Override**:
   - Check in team `W001` at `A1` and click **START GAME**.
   - Click **✓ PASS** by mistake.
   - On the `/pass-confirm` screen (or from `/location/team/W001` if already completed):
     - Click **"Accidental click? Undo this PASS"**.
   - A confirmation modal appears:
     - Header: `Confirm Override: Undo PASS`
     - Displays Team ID `W001` and Station `A1`.
     - Warning: _"This will cancel the recorded PASS completion for this team, allowing them to retry this station. An immutable audit trail entry will be created."_
     - Optional reason field: enter `"Volunteer clicked by mistake"`.
     - Click **Confirm Undo PASS**.
   - **Verification**:
     - Modal shows loading spinner (`Undoing…`).
     - Redirects back to check-in screen.
     - Team `W001` is once again eligible to attempt station `A1`.
     - Database check: `location_completions` row for `W001` at `A1` is removed.
     - Database check: `audit_log` has an entry with `action = 'OVERRIDE_PASS'`, `actor_id`, and reason metadata.
2. **Accidental FAIL Override**:
   - Check in team `W002` at `A1` and click **START GAME**.
   - Click **✗ FAIL** by mistake.
   - On the resulting `/stage1-fail` screen (or `/remedial-assign` screen for Stage 2/3):
     - Click **"Accidental fail? Undo this action"**.
   - A confirmation modal appears:
     - Header: `Confirm Override: Undo FAIL`
     - Displays Team ID and Station.
     - Optional reason field: enter `"Misheard team response"`.
     - Click **Confirm Undo FAIL**.
   - **Verification**:
     - Failure records in `game_attempts` are cleared.
     - Any pending remedial assignment created by this fail is cancelled.
     - Database check: `audit_log` records `action = 'OVERRIDE_FAIL'`.
     - Team is restored to clean state and can immediately retry the challenge.

---

### Scenario 6: Validation Errors — Team ID Not Found vs Wrong Location

**Goal**: Verify that non-existent Team IDs produce clear, distinct errors that are never confused with station/location mismatches.

1. **Invalid Team ID Format**:
   - On `/location`, type `ABC` or `1234` and press Enter.
   - **Verification**: Red validation alert displays:
     `Invalid Team ID format. Expected W, M, or D followed by 3 digits (e.g. W001, M002, D003).`
2. **Non-Existent Team ID**:
   - Enter `W999` (format is valid, but team does not exist in database).
   - Press Enter.
   - **Verification**:
     - Navigates to `/location/team/W999`.
     - Large participant display shows: **`TEAM ID NOT FOUND`** (never `"Wrong Location"`).
     - Subtitle states: _"The entered Team ID does not exist in the system. Check the team's route card for the correct ID."_
     - Operator diagnostic explains: _"Team ID not found in system."_
3. **Station Mismatch (Wrong Location)**:
   - Switch active station to `C1` (CSE Dept — part of Stage 3 for WHITE route).
   - Enter valid team `W001` (currently on Stage 1).
   - **Verification**:
     - Participant display shows: **`WRONG LOCATION`**.
     - Subtitle states: _"This station is not the next required stop for this team."_
     - Operator diagnostic explains: _"Station C1 is not part of Stage 1 for route WHITE."_
     - Clearly distinguishes between an unknown team and an invalid station stop.

---

### Scenario 7: Lost / Damaged Card Replacement (RULE-012, RULE-013)

**Goal**: Verify that Pavilion operators can issue numbered replacement cards, preserve digital history, and enforce atomic sequential numbering.

1. **Log in as Pavilion Operator**:
   - Go to `http://localhost:3000/pavilion`.
   - Look up team `W001`.
   - Click **Replace Card** (or navigate to `/pavilion/team/W001/card-replacement`).
2. **Verify Digital State Summary**:
   - Page lists all currently completed locations and timestamps for `W001` so staff can re-affix stickers to the replacement card.
3. **Issue Replacement**:
   - Select reason: _"Physical card torn in rain"_.
   - Enter physical replacement card serial number.
   - Click **Confirm Card Replacement** (or press Enter).
4. **Verification**:
   - Success alert displays: _"Replacement Card #1 Issued"_.
   - In Supabase `card_replacements`:
     - Row exists with `replacement_number = 1`, `team_id = 'W001'`.
   - If another replacement is issued for `W001`, `replacement_number` automatically increments to `2`.
   - Audit trail in `audit_log` records `CARD_REPLACED`.

---

### Scenario 8: Physical Card Discrepancy Logging (RULE-014)

**Goal**: Verify discrepancy reporting when physical stickers disagree with the database.

1. **Log in as Pavilion Operator**:
   - Go to `/pavilion/team/W001`.
   - Under Card Discrepancy, click **Log Discrepancy**.
2. **Submit Discrepancy**:
   - Case A: Team has physical sticker on card, but DB says incomplete -> Choose `STICKER_PRESENT_DB_INCOMPLETE`.
   - Case B: DB says complete, but team has no sticker -> Choose `DB_COMPLETE_STICKER_MISSING`.
   - Enter location code `B1` and notes: _"Physical card has sticker from station lead, checking timestamp"_.
   - Click **Log Discrepancy**.
3. **Verification**:
   - Success toast appears.
   - Database `card_discrepancies` contains the incident report.
   - The team is flagged in `/admin/anomalies` for Super Admin review.

---

### Scenario 9: Super Admin Command Center & Overrides (RULE-015, RULE-016)

**Goal**: Verify real-time metrics, team directory with team names, anomaly detection, manual stage overrides, and audit trails.

1. **Log in as Super Admin**:
   - Go to `http://localhost:3000/admin/dashboard`.
   - **Verification**:
     - Real-Time Team Progress counts (Stage 1, Stage 2, Stage 3, Finished).
     - Active Remedials count.
     - Card Replacements count.
     - Live Recent Completions and Recent Failures feeds.
2. **Team Directory with Names**:
   - Go to `http://localhost:3000/admin/teams`.
   - **Verification**:
     - Team table displays both Team ID (e.g. `W001`) and human-readable Team Name (e.g. `Baker Street Irregulars`).
     - Search filter supports filtering by Team Name as well as Team ID and participant names.
3. **Anomalies Detection**:
   - Click **Anomalies** (`/admin/anomalies`).
   - If a team completed stations out of order or has unreleased stages, it is automatically flagged in the table.
4. **Manual Override**:
   - Go to `/admin/overrides` (or team detail page).
   - Select team `W002`.
   - Action: `FORCE_STAGE_ADVANCE`.
   - Justification (Mandatory): _"Station network dropout during competition, verified by station lead"_.
   - Click **Submit Override**.
5. **Verification**:
   - Team stage advances immediately.
   - `admin_overrides` and `audit_log` store the record with `admin_id`, timestamp, and mandatory reason.

---

### Scenario 10: Stage 3 Verification & Official Event Finish (RULE-009, RULE-020, RULE-021)

**Goal**: Verify the end-to-end completion workflow where a team finishes Stage 3 locations, arrives at Pavilion, physical Stage 3 card stickers are verified, and official immutable event finish is recorded.

1. **Complete Stage 3 Stations at Locations**:
   - For a team on Stage 3 (e.g. `W001` on WHITE route, requiring `C1` + `C2`):
   - Switch operator station to `C1` (CSE Department) and record **✓ PASS**.
   - Switch operator station to `C2` (Silver Jubilee Auditorium) and record **✓ PASS**.
   - Both Stage 3 stations now have `NORMAL` completions in `location_completions`.
2. **Pavilion Team Lookup**:
   - Log in as `pavilion@scotlandyard.com`.
   - Go to `http://localhost:3000/pavilion/team/W001`.
   - **Verification**:
     - All 6 stations show green `Completed (NORMAL)`.
     - Primary action banner announces: **`Stage 3 Verified Complete! Team has successfully cleared all 3 stages.`**
     - Button **RECORD FINAL FINISH** is prominently displayed.
3. **Verify Physical Stickers & Record Final Finish**:
   - Click **RECORD FINAL FINISH** (navigates to `/pavilion/team/W001/final-completion`).
   - Check the physical route card stickers for both Stage 3 locations (`C1` and `C2`).
   - Checkbox: `[x] Sticker present on card?` for each station.
   - The purple button **RECORD OFFICIAL FINISH** becomes enabled.
   - Click **RECORD OFFICIAL FINISH** (or press Enter).
4. **Verification**:
   - System atomically inserts the Stage 3 transition record into `stage_transitions` and records `teams.finished_at` with official server timestamp in IST.
   - UI transforms to official finish card:
     - 🏆 `FINISHED — Official time: DD/MM/YYYY, HH:MM:SS IST`
     - Status notice: _"Database record saved with immutable server timestamp. No changes permitted."_
   - Database checks:
     - `teams.finished_at` is set.
     - `stage_transitions` has `stage_number = 3`.
     - `audit_log` records `action = 'FINAL_COMPLETION'`.
     - Anomaly view `v_anomaly_premature_final_completion` has 0 rows for this team.

---

## 4. Test Suite Execution

Run the complete automated test suite to ensure 100% test passing and structural integrity:

```powershell
# Run full Vitest suite (44 test files, 474+ unit and integration tests)
npm test

# Run TypeScript type check
npx tsc --noEmit
```
