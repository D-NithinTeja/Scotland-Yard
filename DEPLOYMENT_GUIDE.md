# Scotland Yard Operations Application — Production Deployment Guide

This guide provides a comprehensive, step-by-step walkthrough for deploying the **Scotland Yard Round 1 Operations Application** to **Vercel** with a managed **Supabase** backend.

---

## 1. Architecture & Stack Overview

```
                      ┌──────────────────────────────────────────────┐
                      │              End Users / Staff              │
                      │  Super Admin · Pavilion · Station Operators  │
                      └──────────────────────┬───────────────────────┘
                                             │ HTTPS
                                             ▼
                      ┌──────────────────────────────────────────────┐
                      │             Vercel Edge Network              │
                      │        Next.js App Router (Turbopack)        │
                      │  • Server Components & SSR Route Guards     │
                      │  • API Route Handlers (/api/**)              │
                      │  • Client Stations & Realtime Hooks          │
                      └──────────────────────┬───────────────────────┘
                                             │ REST / WebSocket
                                             ▼
                      ┌──────────────────────────────────────────────┐
                      │            Supabase Cloud Project            │
                      │  • PostgreSQL 15+ (Tables, Views, Triggers)  │
                      │  • Row-Level Security (RLS) Policies         │
                      │  • Managed Auth & JWT Sessions               │
                      │  • PostgreSQL Realtime Replication           │
                      │  • Atomic RPC Functions (Transitions/Finish) │
                      └──────────────────────────────────────────────┘
```

---

## 2. Prerequisites

Before starting, ensure you have:
1. **GitHub Account**: Repository pushed with the latest code.
2. **Supabase Account**: Free or Pro tier at [supabase.com](https://supabase.com).
3. **Vercel Account**: Linked to your GitHub at [vercel.com](https://vercel.com).
4. **Node.js 18+** installed locally (for optional local CLI management).

---

## 3. Step 1: Set Up Supabase Cloud Backend

### 1. Create a New Supabase Project
1. Log in to the [Supabase Dashboard](https://app.supabase.com).
2. Click **New Project**.
3. Fill in the project details:
   - **Name**: `scotland-yard-ops` (or your preferred name)
   - **Database Password**: Generate a secure password and save it in a password manager.
   - **Region**: Choose the closest region to your campus/event location (e.g., `ap-south-1` Mumbai for NITK Surathkal).
   - **Pricing Plan**: Free or Pro.
4. Click **Create new project** and wait 1–2 minutes for provisioning.

### 2. Retrieve Project API Credentials
Navigate to **Project Settings** → **API**:
- **Project URL**: `https://<project-ref>.supabase.co`
- **Project API Keys**:
  - `anon` `public`: Public client key (used by frontend browser and SSR client).
  - `service_role` `secret`: Admin secret key (used strictly by server route handlers to bypass RLS for administrative operations and CSV imports). **Never commit or expose this key on the client!**

### 3. Initialize the Database Schema & Functions
1. In the Supabase Dashboard left sidebar, open the **SQL Editor**.
2. Click **New query**.
3. Open [`supabase/reset_and_seed.sql`](file:///supabase/reset_and_seed.sql) from this repository, copy its entire contents, and paste it into the SQL Editor.
4. Click **Run** (or `Ctrl+Enter` / `Cmd+Enter`).
5. Verify the output reports success. This single script sets up:
   - All 12 tables (`teams`, `locations`, `route_stages`, `remedial_mappings`, `game_attempts`, `location_completions`, `remedial_assignments`, `stage_transitions`, `card_replacements`, `anomaly_flags`, `audit_log`, `user_profiles`).
   - Database constraints and auto-updating `updated_at` triggers.
   - Row Level Security (RLS) policies for `super_admin`, `pavilion_operator`, and `location_operator`.
   - RPC functions (`record_location_completion`, `release_stage`, `record_final_completion`).
   - Real-time audit log triggers and anomaly detection views.
   - Base configuration: 6 campus stations (`A1`–`C2`), 3 routes (`WHITE`, `MILK`, `DARK`), and 12 deterministic remedial mappings.

### 4. Configure Supabase Authentication Settings
1. Navigate to **Authentication** → **Providers** → **Email**:
   - **Enable Email provider**: `ON`
   - **Confirm email**: **Turn OFF** (recommended for campus event staff accounts created by Super Admin to allow immediate login without email verification).
   - **Secure email change**: Optional (can leave default).
2. Navigate to **Authentication** → **URL Configuration**:
   - **Site URL**: Your production domain (or your Vercel deployment URL, e.g. `https://scotland-yard-ops.vercel.app`).
   - **Redirect URLs**: Add `https://<your-vercel-domain>/login` and `http://localhost:3000/login`.

### 5. Create the Initial Super Admin User
1. In Supabase Dashboard, go to **Authentication** → **Users**.
2. Click **Add user** → **Create user**:
   - **Email**: `admin@scotlandyard.com` (or your preferred admin email).
   - **Password**: Set a strong initial password.
   - **Auto Confirm Email**: Checked (`Yes`).
3. Click **Create user**.
4. Copy the newly created user's **User UID** (UUID format).
5. Open the **SQL Editor**, and execute the following query to grant `super_admin` role to this user:
   ```sql
   INSERT INTO public.user_profiles (id, role, assigned_station)
   VALUES (
     '<PASTE_USER_UUID_HERE>',
     'super_admin',
     NULL
   )
   ON CONFLICT (id) DO UPDATE
   SET role = 'super_admin';
   ```
6. Verify by running:
   ```sql
   SELECT u.id, u.email, p.role, p.assigned_station
   FROM auth.users u
   JOIN public.user_profiles p ON u.id = p.id
   WHERE u.email = 'admin@scotlandyard.com';
   ```

---

## 4. Step 2: Deploy Next.js Application to Vercel

### 1. Import Repository into Vercel
1. Log in to [vercel.com](https://vercel.com).
2. Click **Add New…** → **Project**.
3. Select your GitHub repository (`Scotland-Yard`).
4. Click **Import**.

### 2. Configure Build & Framework Settings
- **Framework Preset**: Next.js (auto-detected).
- **Root Directory**: `./` (default).
- **Build Command**: `npm run build` (auto-detected).
- **Output Directory**: `.next` (auto-detected).
- **Install Command**: `npm install` (auto-detected).

### 3. Add Environment Variables in Vercel
In the **Environment Variables** section of the Vercel project configuration, add the following three variables for **Production**, **Preview**, and **Development**:

| Variable Name | Value | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Supabase API endpoint URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGciOiJIUzI1NiIsIn...` | Public Supabase anon client key |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGciOiJIUzI1NiIsIn...` | Private service role key for administrative APIs |

> [!CAUTION]
> Ensure `SUPABASE_SERVICE_ROLE_KEY` is added without the `NEXT_PUBLIC_` prefix so it is **never** bundled into clientside browser code.

### 4. Deploy
1. Click **Deploy**.
2. Vercel will run `npm run build` using Next.js Turbopack compiler.
3. Once completed (approx. 45–60 seconds), your application will be live at `https://<project-name>.vercel.app`!

---

## 5. Step 3: Post-Deployment Smoke Test & Event Day Setup

### 1. Super Admin Login & Dashboard
1. Open your live deployment URL: `https://<project-name>.vercel.app`.
2. You will be automatically redirected to `/login`.
3. Sign in with the Super Admin credentials created in Step 1.
4. Verify you land on `/admin/dashboard`:
   - Realtime event status counters load.
   - Leaderboard is displayed.
   - Navigation links (Teams, Users, Overrides, Anomalies) work cleanly.

### 2. Bulk Import Participating Teams
1. From the Admin Dashboard, click **Teams** (or navigate to `/admin/teams`).
2. Click **Import CSV** (`/admin/teams/import`).
3. Either:
   - Upload your official participant CSV file.
   - Or download and upload [`sample_teams_50.csv`](file:///sample_teams_50.csv) to test with 50 pre-configured teams.
4. The system validates:
   - Format `^[WMD][0-9]{3}$` (White, Milk, Dark routes derived automatically).
   - 3 participant names per team.
   - Team Name, Captain Phone Number, and Captain Email.
5. Click **Import Teams** and verify all teams appear on `/admin/teams`.

### 3. Provision Station & Pavilion Operator Accounts
Super Admins can create operator accounts directly from the UI without accessing Supabase:
1. Navigate to **Users** (`/admin/users`).
2. Click **Create User**:
   - **Pavilion Operators**: Select role `pavilion_operator`.
   - **Station Operators**: Select role `location_operator` and assign their designated station:
     - `A1` (STEP)
     - `A2` (SAC)
     - `B1` (LHC-D)
     - `B2` (New Sports Complex)
     - `C1` (CSE Department)
     - `C2` (Silver Jubilee Auditorium)
3. Share credentials securely with your student volunteers.

### 4. Verify Operator Station Workflows
1. **Station Operator Verification**:
   - Open an incognito browser window.
   - Log in with a Station Operator account (e.g. assigned to `A1`).
   - Verify it lands directly on `/location` with `A1` active.
   - Search for team `W001`.
   - Verify the team's friendly name and participants appear, while Captain Phone and Email remain strictly hidden.
2. **Pavilion Operator Verification**:
   - Log in with a Pavilion Operator account.
   - Verify it lands directly on `/pavilion`.
   - Verify team progress lookups and stage release authorizations function properly.

---

## 6. Event Day Operations & Maintenance

### 1. Resetting Data Between Dry-Runs and Live Event
To wipe test operational data (attempts, completions, overrides) without reconfiguring tables:

#### Option A: Quick Operational Reset via Node CLI
If you have local access with `.env.local` configured:
```powershell
# Clears attempts, completions, audit logs, and teams
node scripts/reset-db.mjs

# Or reset and seed 4 demo teams
node scripts/reset-db.mjs --with-teams
```

#### Option B: Full Schema Reset via Supabase Dashboard
1. Open Supabase **SQL Editor**.
2. Run [`supabase/reset_and_seed.sql`](file:///supabase/reset_and_seed.sql).
3. Re-link your Super Admin profile (Step 1.5).

### 2. Custom Domain Setup (Optional)
If you have a custom event domain (e.g., `scotlandyard.com`):
1. In Vercel, navigate to **Settings** → **Domains**.
2. Add your custom domain (e.g. `ops.scotlandyard.com`).
3. Configure the CNAME record in your DNS provider pointing to `cname.vercel-dns.com`.
4. Update **Site URL** in Supabase Authentication settings to match your custom domain.

### 3. Monitoring & Realtime Dashboard
- During the live event, project the `/admin/dashboard` onto event screens or admin control room monitors.
- Changes made by station operators reflect in real time via Supabase PostgreSQL replication.
- In case of team physical card loss or scanner failure, Pavilion operators can issue instant replacement cards at `/pavilion/team/[team_id]/card-replacement`.

---

## 7. Troubleshooting Common Issues

| Issue | Cause | Resolution |
|---|---|---|
| **Build error: Missing Supabase environment variables** | Variables not set in Vercel | Go to Vercel Project Settings → Environment Variables. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. |
| **Login redirects back to /login with no error** | User exists in Supabase Auth but missing in `user_profiles` table | Check Supabase SQL Editor. Run `SELECT * FROM public.user_profiles WHERE id = '<USER_ID>'`. Insert the row with the appropriate role (`super_admin`, `pavilion_operator`, or `location_operator`). |
| **403 Forbidden on CSV Import or Add Team** | User does not have `super_admin` role | Verify your user profile in Supabase table `user_profiles` has `role = 'super_admin'`. |
| **Realtime counters not updating automatically** | Supabase Realtime not enabled for table replication | Run `ALTER PUBLICATION supabase_realtime ADD TABLE teams, location_completions, anomaly_flags;` in Supabase SQL Editor. (Handled automatically by `reset_and_seed.sql`). |
| **"User already registered" when creating operator in UI** | Email exists in Supabase Auth from a previous dry-run | Delete the stale user from Supabase Dashboard → Authentication → Users, or use a distinct email address. |
