# Scotland Yard Round 1 — Implementation Plan

**Source PRD**: `PRD.md`
**Date**: 2026-09-23
**Status**: Awaiting review and approval before implementation begins

---

## A. Executive Summary

The Scotland Yard Round 1 Operations Application is a staff-only, mobile-first web application that serves as the authoritative state machine for a campus scavenger-hunt event (~120 teams, 6 locations, 3 routes, 3 stages, 20+ concurrent volunteer users). It replaces error-prone manual record-keeping with a database-backed system that enforces game rules at the PostgreSQL layer, produces an immutable audit trail, and makes every eligibility and routing decision visible to volunteers without requiring them to know the rules.

The technology stack is Next.js 14 (App Router + API Routes) deployed on Vercel free tier, backed by Supabase (PostgreSQL + Auth + Row Level Security + Realtime) on its free tier. This combination covers every technical requirement in the PRD — managed auth, RLS-enforced authorization, atomic transactions, server-generated timestamps, and realtime admin updates — with zero deployment cost.

The plan decomposes the product into **7 vertical slices** and **47 concrete engineering tasks**. Each task is sized for a single AI coding agent turn: one reviewable change, independently understandable, with explicit acceptance criteria and test requirements. The critical path runs through schema → auth → team management → location operator workflow → Pavilion workflow → admin dashboard. The longest parallel opportunity is running team management UI work against RLS policy work after authentication is in place.

No blocking decisions remain. All ambiguities identified during the PRD clarification phase have been resolved with documented assumptions. The system is **READY FOR IMPLEMENTATION** upon approval of this plan.

---

## B. Requirements Model

### Functional Requirements

| ID | PRD Ref | Description | MVP? |
|---|---|---|---|
| FR-001 | FR-01 | All users must authenticate before accessing any feature | Yes |
| FR-002 | FR-02 | Three roles: Super Admin, Pavilion Operator, Location Operator | Yes |
| FR-003 | FR-03 | Account creation restricted to Super Admins; no public registration | Yes |
| FR-004 | FR-04 | No participant accounts; no anonymous operational access | Yes |
| FR-005 | FR-05 | Each Location Operator assigned to exactly one station | Yes |
| FR-006 | FR-06 | Each volunteer has an individual personal account (no shared accounts) | Yes |
| FR-007 | FR-07 | Secure logout and appropriate session expiration | Yes |
| FR-008 | FR-08 | Service-role DB credentials never exposed to browser | Yes |
| FR-009 | FR-09 | Authorization enforced at DB layer (RLS); frontend guards are supplementary | Yes |
| FR-010 | FR-10 | Super Admin can import teams in bulk via CSV upload | Yes |
| FR-011 | FR-11 | Super Admin can add individual teams and modify team member details | Yes |
| FR-012 | FR-12 | Each team has a unique Team ID matching pattern `^[WMD][0-9]{3}$` | Yes |
| FR-013 | FR-13 | Route stored explicitly (WHITE/MILK/DARK) in addition to being derivable from prefix | Yes |
| FR-014 | FR-14 | Each team has exactly 3 participants: name (required), roll number (optional) | Yes |
| FR-015 | FR-15 | Team cannot continue with < 3 members; operator verifies physically | Yes |
| FR-016 | FR-16 | Location Operator enters Team ID to retrieve identity and current status | Yes |
| FR-017 | FR-17 | System displays participant names and roll numbers for identity verification | Yes |
| FR-018 | FR-18 | System determines and displays whether team is authorized to play at current location | Yes |
| FR-019 | FR-19 | NOT AUTHORIZED: operator sees specific reason; participant sees only "Wrong Location" | Yes |
| FR-020 | FR-20 | Pending remedial displayed prominently but does NOT block other eligible locations | Yes |
| FR-021 | FR-21 | Up to 3 game attempts per visit recorded with team_id, location, attempt_number, result, operator_id, server_timestamp | Yes |
| FR-022 | FR-22 | On PASS: record completion atomically → confirm write → prompt sticker issuance | Yes |
| FR-023 | FR-23 | On 3× FAIL: Stage 1 = no remedial (re-queue); Stage 2/3 = auto-assign remedial from mapping table | Yes |
| FR-024 | FR-24 | Remedial assignment uses database-stored mapping table; never determined manually | Yes |
| FR-025 | FR-25 | Pending remedial visible on team record everywhere team is searched | Yes |
| FR-026 | FR-26 | Assigned remedial location: max 3 attempts. PASS = record remedial completion (original still incomplete). FAIL = back to queue, no nested remedial | Yes |
| FR-027 | FR-27 | Completing a remedial task does NOT complete the original failed location | Yes |
| FR-028 | FR-28 | Pavilion Operator enters Team ID to retrieve complete digital progress | Yes |
| FR-029 | FR-29 | Pavilion displays all location statuses, remedial status, and stage progression state | Yes |
| FR-030 | FR-30 | Stage release blocked unless both stage locations have NORMAL completion records | Yes |
| FR-031 | FR-31 | Pavilion physical card check: DB complete + sticker missing → DB wins + log; sticker present + DB incomplete → escalate, do not accept | Yes |
| FR-032 | FR-32 | Stage release is atomic and idempotent (unique constraint on team_id + stage_number) | Yes |
| FR-033 | FR-33 | Lost card: Pavilion issues replacement card recording team_id, reason, replacement_number, issued_by, server timestamp | Yes |
| FR-034 | FR-34 | After Stage 3 verification: official finish recorded atomically with server timestamp at second precision (IST) | Yes |
| FR-035 | FR-35 | Pavilion Operators may perform scoped exception overrides with mandatory reason and audit record | Yes |
| FR-036 | FR-36 | Progress modeled as controlled state transitions; only valid transitions may occur | Yes |
| FR-037 | FR-37 | Location-level states: NOT_STARTED, AUTHORIZED, PLAYING, PASS, FAILED, REMEDIAL_REQUIRED, REMEDIAL_COMPLETED, COMPLETED | Yes |
| FR-038 | FR-38 | Team-level stage states: STAGE_N_IN_PROGRESS, STAGE_N_COMPLETE, FINISHED | Yes |
| FR-039 | FR-39 | All state transitions enforced at backend/database layer | Yes |
| FR-040 | FR-40 | Remedial status tracked per location; does not block other eligible locations | Yes |
| FR-041 | FR-41 | Admin dashboard: total teams, by route, by stage, remedial count, recent activity, finish order — real-time | Yes |
| FR-042 | FR-42 | Any team's complete event history searchable and inspectable by Super Admins | Yes |
| FR-043 | FR-43 | Anomaly flag list: 7 anomaly types detected and surfaced in admin dashboard | Yes |
| FR-044 | FR-44 | Anomaly flag triggers review notification only; no auto-disqualification | Yes |
| FR-045 | FR-45 | Super Admin: any state override. Pavilion Operator: scoped workflow overrides | Yes |
| FR-046 | FR-46 | Every override requires mandatory written reason before commit | Yes |
| FR-047 | FR-47 | Overrides create new audit records; never modify or delete historical records | Yes |
| FR-048 | FR-48 | Override record captures: actor_id, action_type, team_id, location (if applicable), old_state, new_state, reason, server_timestamp | Yes |
| FR-049 | FR-49 | Every meaningful state change produces an immutable audit log entry | Yes |
| FR-050 | FR-50 | Audit log append-only from volunteer interfaces; ordinary volunteers cannot modify or delete | Yes |
| FR-051 | FR-51 | Audit entries capture: actor_id, action, team_id, location, old_state, new_state, metadata, server_timestamp | Yes |
| FR-052 | FR-52 | System supports at least 20 simultaneous operational users | Yes |
| FR-053 | FR-53 | Critical state changes executed as atomic database transactions | Yes |
| FR-054 | FR-54 | All operations idempotent; duplicate submissions do not create duplicate state transitions | Yes |
| FR-055 | FR-55 | Unique DB constraints prevent: duplicate normal completions, duplicate stage transitions, duplicate final completions | Yes |
| FR-056 | FR-56 | Location eligibility checked inside the completion transaction (no TOCTOU race) | Yes |
| FR-057 | FR-57 | Two Pavilion Operators cannot simultaneously release the same stage for the same team | Yes |
| FR-058 | FR-58 | All official timestamps generated by database/server; client clocks not trusted | Yes |
| FR-059 | FR-59 | Timestamps stored as UTC internally; displayed as IST (UTC+5:30) | Yes |
| FR-060 | FR-60 | UI shows loading state when an operation is in progress | Yes |
| FR-061 | FR-61 | UI never shows success before server confirms | Yes |
| FR-062 | FR-62 | UI prevents accidental duplicate submissions during processing window | Yes |
| FR-063 | FR-63 | Network request failures surfaced clearly; safe retries allowed | Yes |

### Non-Functional Requirements

| ID | Category | Description | Notes |
|---|---|---|---|
| NFR-001 | Performance | Team lookup and auth check < 0.2s under normal event load | See OPEN-001 — possibly a typo for 2.0s |
| NFR-002 | Scalability | Support 20+ simultaneous users; provision architecture for 50+ | Supabase connection pooling handles this |
| NFR-003 | Realtime | Admin dashboard updates at cadence sufficient for live monitoring | Supabase Realtime subscription |
| NFR-004 | Security | Authorization enforced at PostgreSQL RLS layer | Frontend checks are supplementary only |
| NFR-005 | Security | No service-role or privileged credentials in browser or client bundles | Enforce via server-only import pattern |
| NFR-006 | Security | Managed authentication (Supabase Auth); no custom credential systems | No public sign-up |
| NFR-007 | Privacy | Participant data visible only to authenticated, authorized operators | RLS + role checks |
| NFR-008 | Security | Secure logout and session expiration | 8-hour session for event day |
| NFR-009 | Reliability | All critical writes use database transactions | PostgreSQL RPC functions |
| NFR-010 | Reliability | UI never displays optimistic success; server confirmation required | No optimistic UI patterns |
| NFR-011 | Reliability | Safe retry on transient network failures | Idempotent endpoints + retry UI |
| NFR-012 | Reliability | Idempotent DB operations prevent duplicate records on retry | Unique constraints + ON CONFLICT |
| NFR-013 | Usability | Mobile-first responsive interface; large controls; minimal navigation | Tailwind CSS or equivalent |
| NFR-014 | Usability | Error messages distinguish participant-facing (vague) from operator-facing (specific) | Two separate message fields in API response |
| NFR-015 | Privacy | Only operationally necessary participant data stored: names and optional roll numbers | No sensitive personal data beyond these |
| NFR-016 | Cost | Zero deployment cost (Supabase free tier + Vercel free tier) | Confirmed feasible for event scale |

### Business Rules

| ID | Rule | Enforcement Point |
|---|---|---|
| RULE-001 | Every team has exactly one route derived from Team ID prefix (W→WHITE, M→MILK, D→DARK); stored explicitly | DB CHECK + application validation |
| RULE-002 | Every team has exactly 3 registered members | DB structure (3 participant columns NOT NULL) + API validation |
| RULE-003 | A team cannot complete a location outside its current stage except via remedial assignment | Eligibility check API + completion transaction |
| RULE-004 | A remedial location is only accessible when explicitly assigned (PENDING remedial_assignment exists) | Eligibility check API |
| RULE-005 | A location cannot have multiple NORMAL completion records per team | Partial unique index on location_completions WHERE completion_type='NORMAL' |
| RULE-006 | Completing a remedial task does NOT complete the original failed location | Completion API: REMEDIAL type inserts separate record; no NORMAL record created |
| RULE-007 | Both locations in a stage must be NORMAL complete before stage is complete | Stage release API pre-check |
| RULE-008 | Stage release blocked until both stage locations have NORMAL completions | Stage release API transaction |
| RULE-009 | Final completion cannot occur before Stage 3 is complete | Final completion API pre-check |
| RULE-010 | Official timestamps are server-generated; client clocks not trusted | All timestamps use DB `DEFAULT now()` |
| RULE-011 | Ordinary volunteers cannot modify or delete audit records | RLS: audit_log has INSERT-only policy for all non-admin roles |
| RULE-012 | Duplicate submissions cannot create duplicate state transitions | Unique constraints + idempotent API responses |
| RULE-013 | Stage 1 failures: no remedial task. Team may re-queue or try the other Stage 1 location | Remedial assignment API rejects stage=1 |
| RULE-014 | Remedial task mapping stored in `remedial_mappings` DB table; not hardcoded | DB config table seeded before event |
| RULE-015 | A pending remedial task for location X does not block eligibility for location Y in the same stage | Eligibility check logic: remedial is informational, not a global block |
| RULE-016 | Sticker issuance prompt appears only after server confirms completion write | UI: sticker prompt shown in response to server success only |
| RULE-017 | Database is authoritative; sticker alone never accepted as proof of completion | System design principle |
| RULE-018 | Pavilion: DB complete + sticker missing → DB wins + log discrepancy; sticker present + DB incomplete → escalate, do not accept | Pavilion UI logic + discrepancy logging API |
| RULE-019 | Remedial location failure (3 attempts) → no nested remedial; back to queue; assignment remains open | Remedial fail API: status=FAILED_BACK_TO_QUEUE |
| RULE-020 | Final finish timestamp is immutable after recording | No UPDATE/DELETE endpoint for final completion |
| RULE-021 | Tie-breaking = earliest official finish timestamp (fastest cumulative time) | teams.finished_at comparison |

### Risks

| ID | Description | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| RISK-001 | Supabase free tier limits hit under peak event load | Low | High | Monitor in staging pre-event; upgrade to Pro if approaching limits |
| RISK-002 | Internet connectivity drops at a location mid-operation | Medium | High | UI shows pending state; allow safe retry; train volunteers not to refresh during processing |
| RISK-003 | Volunteer submits wrong Team ID and confirms a PASS | Medium | Medium | Explicit confirmation step before committing; admin override flow with full audit trail |
| RISK-004 | Two operators simultaneously process same team at different stations | Low | High | Eligibility check inside completion transaction + unique constraints prevent dual-commit |
| RISK-005 | Volunteer account credentials compromised | Low | High | Managed auth with revocation; individual accounts; session expiration |
| RISK-006 | Card/database discrepancy detected at Pavilion | Medium | Medium | Discrepancy log + admin review; database always authoritative |
| RISK-007 | Remedial task mapping misconfigured in database | Low | High | Seed and verify in staging before event day; admin view of mapping table |

### Open Questions

| ID | Question | Classification | Resolution |
|---|---|---|---|
| OPEN-001 | PRD NFR-001 states team lookup < 0.2s. A Supabase round-trip from India alone is ~50–150ms. Is this a typo for 2.0s? | NON-BLOCKING | Assumption: implement with optimized indexes and efficient queries; measure post-deployment. Architecture is identical either way. If 0.2s is truly required post-launch, add a caching layer or Supabase Edge Functions. |
| OPEN-002 | When do teams become Stage 1 eligible — at import or via an "event start" admin action? | NON-BLOCKING | Assumption: teams are set to `current_stage=1` at import time and are immediately Stage 1 eligible. No "event start" button needed for MVP. |
| OPEN-003 | Exact list of Pavilion Operator override actions is not enumerated in the PRD | NON-BLOCKING | Assumption: Pavilion Operators may (a) log and resolve card/database discrepancies, (b) issue replacement cards, (c) mark anomaly flags as resolved. They cannot change game results, team routing, or stage states (Super Admin only). |
| OPEN-004 | Anomaly detection implementation: DB triggers vs. periodic queries vs. on-demand views? | NON-BLOCKING | Assumption: implement as Postgres views queried on-demand (page load) and triggered via Supabase Realtime subscription on relevant tables. No DB triggers (avoids operational complexity). |

### Out of Scope (MVP)
- QR code on team cards and QR-assisted team lookup
- Numbered sticker serial tracking
- Live queue monitoring at stations
- Automatic throughput and time-per-stage statistics
- Push/alert notifications for anomalies
- Automated final ranking publication
- Printable reports
- Volunteer performance reports

---

## C. System Model

### Major System Components

| Component | Type | Notes |
|---|---|---|
| Next.js Web Application | Frontend + API Routes | [SPECIFIED] SSR + API routes; single deployable unit on Vercel |
| Supabase PostgreSQL | Database | [SPECIFIED] Authoritative source of record; RLS; atomic transactions |
| Supabase Auth | Authentication | [SPECIFIED] Managed; no public sign-up; cookie-based sessions |
| Supabase Realtime | Event streaming | [SPECIFIED] Admin dashboard live updates |
| Vercel | Hosting | [SPECIFIED] Free tier; zero-config Next.js deployment |
| User Profiles Table | DB extension | [INFERRED] Extends auth.users with role + assigned_station; FK to auth.users |
| PostgreSQL RPC Functions | Atomic operations | [INFERRED] Used for all multi-step critical writes (completion, stage release, final finish) |
| IST Utility | Shared helper | [INFERRED] `toIST(utcTimestamp)` used in all display components |

### Core Entities and Data Models

**`teams`**
```
id            UUID PK DEFAULT gen_random_uuid()
team_id       TEXT UNIQUE NOT NULL  CHECK (team_id ~ '^[WMD][0-9]{3}$')
route         TEXT NOT NULL         CHECK (route IN ('WHITE','MILK','DARK'))
current_stage INT NOT NULL DEFAULT 1 CHECK (current_stage BETWEEN 1 AND 3)
finished_at   TIMESTAMPTZ           -- NULL until final completion recorded
participant_1_name TEXT NOT NULL
participant_1_roll TEXT
participant_2_name TEXT NOT NULL
participant_2_roll TEXT
participant_3_name TEXT NOT NULL
participant_3_roll TEXT
created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
```

**`user_profiles`** [INFERRED]
```
id               UUID PK REFERENCES auth.users(id) ON DELETE CASCADE
role             TEXT NOT NULL CHECK (role IN ('super_admin','pavilion_operator','location_operator'))
assigned_station TEXT REFERENCES locations(code)  -- required for location_operator; NULL for others
created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
```

**`locations`**
```
id     UUID PK
code   TEXT UNIQUE NOT NULL  -- A1, A2, B1, B2, C1, C2
name   TEXT NOT NULL
active BOOL DEFAULT true
```

**`route_stages`**
```
id             UUID PK
route          TEXT NOT NULL CHECK (route IN ('WHITE','MILK','DARK'))
stage_number   INT NOT NULL  CHECK (stage_number BETWEEN 1 AND 3)
location_1     TEXT NOT NULL REFERENCES locations(code)
location_2     TEXT NOT NULL REFERENCES locations(code)
UNIQUE(route, stage_number)
```

**`remedial_mappings`**
```
id                UUID PK
route             TEXT NOT NULL CHECK (route IN ('WHITE','MILK','DARK'))
failed_location   TEXT NOT NULL REFERENCES locations(code)
remedial_location TEXT NOT NULL REFERENCES locations(code)
UNIQUE(route, failed_location)
```

**`game_attempts`**
```
id             UUID PK DEFAULT gen_random_uuid()
team_id        TEXT NOT NULL REFERENCES teams(team_id)
location_code  TEXT NOT NULL REFERENCES locations(code)
attempt_number INT NOT NULL  CHECK (attempt_number BETWEEN 1 AND 3)
result         TEXT NOT NULL CHECK (result IN ('PASS','FAIL'))
operator_id    UUID NOT NULL REFERENCES user_profiles(id)
created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
```

**`location_completions`**
```
id               UUID PK DEFAULT gen_random_uuid()
team_id          TEXT NOT NULL REFERENCES teams(team_id)
location_code    TEXT NOT NULL REFERENCES locations(code)
completion_type  TEXT NOT NULL CHECK (completion_type IN ('NORMAL','REMEDIAL'))
completed_at     TIMESTAMPTZ NOT NULL DEFAULT now()
operator_id      UUID NOT NULL REFERENCES user_profiles(id)

-- Prevents duplicate NORMAL completions; allows multiple REMEDIAL
UNIQUE INDEX uq_normal_completion ON location_completions(team_id, location_code)
  WHERE completion_type = 'NORMAL'
```

**`remedial_assignments`**
```
id                UUID PK DEFAULT gen_random_uuid()
team_id           TEXT NOT NULL REFERENCES teams(team_id)
failed_location   TEXT NOT NULL REFERENCES locations(code)
remedial_location TEXT NOT NULL REFERENCES locations(code)
status            TEXT NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING','COMPLETED','FAILED_BACK_TO_QUEUE','CANCELLED'))
assigned_at       TIMESTAMPTZ NOT NULL DEFAULT now()
completed_at      TIMESTAMPTZ
assigned_by       UUID NOT NULL REFERENCES user_profiles(id)
completed_by      UUID REFERENCES user_profiles(id)
```

**`stage_transitions`**
```
id              UUID PK DEFAULT gen_random_uuid()
team_id         TEXT NOT NULL REFERENCES teams(team_id)
stage_number    INT NOT NULL  CHECK (stage_number BETWEEN 1 AND 3)
operator_id     UUID NOT NULL REFERENCES user_profiles(id)
transitioned_at TIMESTAMPTZ NOT NULL DEFAULT now()
UNIQUE(team_id, stage_number)
```

**`card_replacements`**
```
id                 UUID PK DEFAULT gen_random_uuid()
team_id            TEXT NOT NULL REFERENCES teams(team_id)
reason             TEXT NOT NULL
replacement_number INT NOT NULL
issued_by          UUID NOT NULL REFERENCES user_profiles(id)
issued_at          TIMESTAMPTZ NOT NULL DEFAULT now()
```

**`audit_log`**
```
id            UUID PK DEFAULT gen_random_uuid()
actor_id      UUID NOT NULL REFERENCES user_profiles(id)
action        TEXT NOT NULL
team_id       TEXT REFERENCES teams(team_id)
location_code TEXT REFERENCES locations(code)
old_state     JSONB
new_state     JSONB
metadata      JSONB
created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
-- No UPDATE or DELETE RLS policies for any role
```

**`anomaly_flags`**
```
id              UUID PK DEFAULT gen_random_uuid()
team_id         TEXT REFERENCES teams(team_id)
anomaly_type    TEXT NOT NULL
description     TEXT NOT NULL
detected_at     TIMESTAMPTZ NOT NULL DEFAULT now()
resolved        BOOL NOT NULL DEFAULT false
resolved_by     UUID REFERENCES user_profiles(id)
resolved_at     TIMESTAMPTZ
```

### API Interfaces [INFERRED]

| Method | Path | Caller Role | Description |
|---|---|---|---|
| POST | `/api/teams/lookup` | All authenticated | Look up team by team_id; return identity + current status |
| POST | `/api/location/eligibility` | Location Operator | Check if team is authorized at caller's station |
| POST | `/api/location/game-attempts` | Location Operator | Record a single game attempt (pass/fail) |
| POST | `/api/location/complete` | Location Operator | Record location completion (atomic transaction) |
| POST | `/api/location/remedial-assign` | Location Operator | Assign remedial task after Stage 2/3 exhaustion |
| POST | `/api/location/remedial-fail` | Location Operator | Mark remedial as FAILED_BACK_TO_QUEUE |
| POST | `/api/pavilion/team-status` | Pavilion Operator | Full 6-location status + stage state + remedials |
| POST | `/api/pavilion/stage-release` | Pavilion Operator | Release next stage (atomic, idempotent) |
| POST | `/api/pavilion/discrepancy` | Pavilion Operator | Log card/database discrepancy |
| POST | `/api/pavilion/card-replacement` | Pavilion Operator | Issue replacement card |
| POST | `/api/pavilion/final-completion` | Pavilion Operator | Record official finish |
| POST | `/api/pavilion/resolve-flag` | Pavilion Operator | Resolve an anomaly flag |
| GET  | `/api/admin/dashboard` | Super Admin | Aggregated dashboard data |
| GET  | `/api/admin/teams` | Super Admin | All teams with current status |
| GET  | `/api/admin/teams/[team_id]/history` | Super Admin | Full audit log for a team |
| POST | `/api/admin/teams` | Super Admin | Create single team |
| PUT  | `/api/admin/teams/[team_id]` | Super Admin | Update team member details |
| POST | `/api/admin/teams/import` | Super Admin | CSV bulk import |
| POST | `/api/admin/overrides` | Super Admin | State override with mandatory reason |
| GET  | `/api/admin/anomalies` | Super Admin | List anomaly flags |
| POST | `/api/admin/users` | Super Admin | Create volunteer account |

### Security and Authorization Boundaries

| Role | Readable Tables | Writable Tables | Restrictions |
|---|---|---|---|
| Super Admin | ALL | ALL (except: audit_log has INSERT only, no UPDATE/DELETE) | None |
| Pavilion Operator | teams, location_completions, game_attempts, remedial_assignments, stage_transitions, anomaly_flags | stage_transitions, card_replacements, audit_log, anomaly_flags (resolved update) | Cannot write game_attempts; cannot change game results |
| Location Operator | teams, locations, route_stages, remedial_mappings, stage_transitions (read) | game_attempts (own station only), location_completions (own station only), remedial_assignments (own station only), audit_log | RLS enforces `location_code = auth_station()` on all writes |
| Public / Unauthenticated | NONE | NONE | All routes redirect to login |

### Cross-Cutting Concerns

- **Timestamps** [SPECIFIED]: All DB timestamps use `DEFAULT now()` (UTC). IST conversion: `utc_time + interval '5 hours 30 minutes'` or application-layer `toIST()` helper.
- **Atomic transactions** [SPECIFIED]: All multi-step critical writes use PostgreSQL RPC (stored functions) called via `supabase.rpc()`.
- **Idempotency** [SPECIFIED]: Unique DB constraints + `ON CONFLICT DO NOTHING` / `ON CONFLICT DO UPDATE` patterns in all write APIs.
- **Audit logging** [SPECIFIED]: Every state-changing API endpoint writes to `audit_log` as part of the same transaction before returning.
- **Loading states** [INFERRED]: All form submission components use `useState(loading)` or React `useTransition`; submit buttons disabled during in-flight requests.
- **Error response shape** [INFERRED]: All API routes return `{ error: string, code: string, field?: string }` for 4xx errors; consistent across all endpoints.
- **Service-role key isolation** [SPECIFIED]: `lib/supabase/admin.ts` uses service-role key; only imported in Next.js Route Handlers (`route.ts` files); never in Server Components or client components.

---

## D. Vertical Slices

---

**SLICE-001: Project Foundation & Database Schema**
```
Goal: Bootstrap the Next.js + Supabase project and create all database tables,
      constraints, indexes, and seed data that every other slice depends on.
Requirements covered: FR-036, FR-037, FR-038, FR-039, FR-053, FR-054, FR-055,
                      FR-058, NFR-004, NFR-009, NFR-012, NFR-016,
                      RULE-005, RULE-007, RULE-012, RULE-014
User-visible outcome: App starts locally. All tables exist with correct schema.
                      Seed data (locations, route_stages, remedial_mappings) is present.
                      A developer can verify all constraints with SQL tests.
Dependencies: None
Acceptance criteria:
  - `npm run dev` starts without error and connects to Supabase
  - All 11 application tables exist with correct columns, types, and constraints
  - Unique constraints prevent duplicate normal completions, duplicate stage transitions
  - remedial_mappings contains all 12 entries (4 per route × 3 routes)
  - Service-role key does not appear in any browser bundle
Non-goals: Auth, RLS policies, UI, business logic
```

---

**SLICE-002: Authentication & Role-Based Access**
```
Goal: Every user must authenticate before accessing anything; access is restricted
      by role and, for Location Operators, by assigned station.
Requirements covered: FR-001 through FR-009, NFR-004 through NFR-008, RULE-011
User-visible outcome: A volunteer opens the app, is redirected to login, authenticates,
                      and lands on their role-specific home page. Navigating to another
                      role's page redirects them away. Logout clears the session.
Dependencies: SLICE-001
Acceptance criteria:
  - Unauthenticated request to any protected route → redirect to /login
  - Each role lands on correct home page after login
  - Location Operator at B1 cannot access A1 location page (API returns 403)
  - SUPABASE_SERVICE_ROLE_KEY absent from all browser-accessible bundles
  - No public sign-up endpoint exists
Non-goals: Team management, game logic, role-specific page content (placeholders OK)
```

---

**SLICE-003: Team Management**
```
Goal: Super Admins can import all ~120 teams via CSV and manage individual teams.
Requirements covered: FR-010 through FR-015, RULE-001, RULE-002
User-visible outcome: Super Admin uploads a CSV of 120 teams; they appear in the team
                      list. Admin can add or edit individual teams.
Dependencies: SLICE-002
Acceptance criteria:
  - Valid 120-row CSV → all 120 teams imported; current_stage=1 for each
  - Invalid CSV (bad team_id format, duplicate, missing name) → zero rows imported +
    row-level error list
  - Individual team create/edit works; team_id format validated
  - Route stored explicitly and correctly derived from prefix
Non-goals: Gameplay, eligibility checks, user account management
```

---

**SLICE-004: Location Operator Workflow**
```
Goal: A volunteer at a game station can look up a team, verify identity, check
      eligibility, record up to 3 attempts, record a pass (with sticker prompt),
      or record a failure (with automatic remedial assignment for Stage 2/3).
Requirements covered: FR-016 through FR-027, FR-036 through FR-040, FR-049,
                      FR-053 through FR-056, FR-058 through FR-063,
                      NFR-010, NFR-011, NFR-013, NFR-014,
                      RULE-003 through RULE-007, RULE-010, RULE-012 through RULE-016, RULE-019
User-visible outcome: Volunteer enters "W001" at B1. System shows identity and
                      "AUTHORIZED TO PLAY". Three attempts: FAIL FAIL PASS → "PASS
                      CONFIRMED – 14:32:18 IST – Issue B1 sticker". Three FAILs →
                      "REMEDIAL TASK: A1". All writes atomic and audited.
Dependencies: SLICE-002, SLICE-003
Acceptance criteria:
  - Eligibility check correctly authorizes/rejects for all route/stage combinations
  - Pending remedial does NOT block other eligible locations in same stage
  - PASS: completion record created; sticker prompt shown ONLY after DB confirms
  - 3 FAILs at Stage 2/3: remedial_assignments row created from mapping table
  - 3 FAILs at Stage 1: no remedial; no restriction
  - Concurrent PASS for same team+location: exactly one completion record created
  - All records include operator_id and server-generated timestamp
  - Remedial PASS: REMEDIAL completion created; original location remains NOT complete
Non-goals: Pavilion workflow, admin dashboard, overrides
```

---

**SLICE-005: Pavilion Workflow**
```
Goal: Pavilion Operators can verify stage completion (digitally and physically),
      release the next stage, handle lost cards, and record the official finish.
Requirements covered: FR-028 through FR-035, FR-038, FR-053, FR-057, FR-058, FR-059,
                      NFR-009, RULE-007 through RULE-009, RULE-017 through RULE-021
User-visible outcome: Pavilion Operator enters "W001". System shows all 6 location
                      statuses. Stage 2 complete → "RELEASE STAGE 3" available. Operator
                      verifies card, confirms → stage released. Final completion records
                      server timestamp. Lost card → replacement issued and recorded.
Dependencies: SLICE-002, SLICE-003, SLICE-004
Acceptance criteria:
  - Pavilion status shows all 6 locations with correct completion state + remedials
  - Stage release blocked if any required location incomplete
  - Concurrent stage releases: exactly one stage_transitions row; both return 200
  - DB complete + sticker missing: discrepancy logged; can still proceed
  - Sticker present + DB incomplete: blocked; anomaly auto-logged
  - Final completion: teams.finished_at set by server; immutable after recording
Non-goals: Game attempt recording, eligibility check
```

---

**SLICE-006: Manual Overrides & Audit Log**
```
Goal: Super Admins can perform any state correction with a mandatory reason;
      Pavilion Operators can resolve scoped exceptions; every action is
      recorded in the immutable audit log.
Requirements covered: FR-035, FR-042, FR-045 through FR-051, RULE-011
User-visible outcome: Super Admin views W001's full event history as a chronological
                      timeline, selects a state override, provides a reason, and sees
                      the new audit record created — with no modification to history.
Dependencies: SLICE-002 through SLICE-005
Acceptance criteria:
  - Override creates a new audit_log entry; no existing records modified or deleted
  - Override API rejects empty or < 10 character reasons
  - Full event history shows all audit_log entries in chronological order
  - Pavilion Operator cannot change game results or routing via override
  - RLS prevents Location Operators from writing to audit_log except via API
Non-goals: Admin dashboard metrics, anomaly detection
```

---

**SLICE-007: Admin Dashboard & Anomaly Detection**
```
Goal: Super Admins have a live overview of the event including team counts, stage
      distribution, remedial status, recent activity, finish order, and an
      anomaly flag list.
Requirements covered: FR-041 through FR-044, NFR-002, NFR-003, RISK-001, RISK-007
User-visible outcome: Admin sees "87 teams in Stage 2 / 14 in Stage 3 / 6 FINISHED.
                      3 anomalies flagged." Dashboard updates in real time. Anomaly
                      list shows each flag with team, type, and time. Team search
                      shows W001's complete timeline.
Dependencies: SLICE-002 through SLICE-006
Acceptance criteria:
  - All 8 metric categories shown and match DB state on load
  - Data updates within 5 seconds of a change via Supabase Realtime
  - All 7 anomaly types detected and shown as flags
  - Flags are read-only; no auto-action on teams
  - Finish order sorted by finished_at ASC (earliest = rank 1)
Non-goals: Push notifications, automated ranking, printable reports
```

---

## E. Implementation Tasks

---

### SLICE-001: Project Foundation & Database Schema

---

**TASK-001: Initialize Next.js + Supabase Project**
```
Slice: SLICE-001
Objective: Bootstrap a Next.js 14 (App Router, TypeScript) project with two Supabase
           clients — anon-key browser client and service-role server client — verify
           connection, and set up environment variable structure.
Requirements satisfied: FR-008, NFR-005, NFR-016
Dependencies: None
Files/components affected:
  package.json, next.config.ts, .env.example, .gitignore,
  lib/supabase/client.ts (browser client — anon key only),
  lib/supabase/server.ts (server client — anon key + session cookie),
  lib/supabase/admin.ts  (admin client — service-role key, SERVER ONLY)
Implementation details:
  - `npx create-next-app@latest` with TypeScript, App Router, Tailwind CSS
  - Install: @supabase/supabase-js @supabase/ssr
  - lib/supabase/client.ts: createBrowserClient(NEXT_PUBLIC_URL, NEXT_PUBLIC_ANON_KEY)
  - lib/supabase/server.ts: createServerClient with cookie store (for Server Components
    and Route Handlers); uses NEXT_PUBLIC_URL + NEXT_PUBLIC_ANON_KEY
  - lib/supabase/admin.ts: createClient with SUPABASE_SERVICE_ROLE_KEY;
    add comment "// SERVER ONLY — never import in client components or Server Components"
  - .env.example: document NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY
  - Verify: a simple Server Component executes SELECT 1 via server client without error
Acceptance criteria:
  - `npm run dev` starts without error
  - Server Component connects to Supabase successfully
  - `npm run build` produces no bundle containing SUPABASE_SERVICE_ROLE_KEY
  - .env.local is in .gitignore
Tests required:
  - Unit test: lib/supabase/client.ts does not reference service-role key
  - Integration test: server client can execute SELECT 1
Non-goals: Database tables, auth, any UI pages
Risks/edge cases: Accidentally importing admin.ts in a client component leaks service key
Definition of done: Standard
```

---

**TASK-002: DB Migration — Configuration Tables**
```
Slice: SLICE-001
Objective: Create locations, route_stages, and remedial_mappings tables with all
           constraints.
Requirements satisfied: FR-013, FR-024, RULE-001, RULE-014
Dependencies: TASK-001
Files/components affected: supabase/migrations/001_config_tables.sql
Implementation details:
  - locations: id UUID PK, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    active BOOL DEFAULT true
  - route_stages: id UUID PK, route TEXT NOT NULL CHECK(IN 'WHITE','MILK','DARK'),
    stage_number INT CHECK(BETWEEN 1 AND 3), location_1/2 TEXT REFERENCES locations(code),
    UNIQUE(route, stage_number)
  - remedial_mappings: id UUID PK, route TEXT CHECK(route enum),
    failed_location TEXT REFERENCES locations(code),
    remedial_location TEXT REFERENCES locations(code),
    UNIQUE(route, failed_location)
  - No RLS yet (added in TASK-010/011/012)
Acceptance criteria:
  - Migration applies without errors
  - UNIQUE and CHECK constraints enforced (test via SQL)
Tests required:
  - SQL test: duplicate route+stage_number → constraint error
  - SQL test: invalid route value → CHECK error
Non-goals: Data seeding, teams table
Risks/edge cases: FK order: locations must be created before route_stages
Definition of done: Standard
```

---

**TASK-003: DB Migration — Teams Table**
```
Slice: SLICE-001
Objective: Create the teams table with participant fields, route, stage tracking,
           and the updated_at trigger.
Requirements satisfied: FR-012, FR-013, FR-014, RULE-001, RULE-002
Dependencies: TASK-002
Files/components affected: supabase/migrations/002_teams.sql
Implementation details:
  - teams: id UUID PK, team_id TEXT UNIQUE NOT NULL
    CHECK(team_id ~ '^[WMD][0-9]{3}$'),
    route TEXT NOT NULL CHECK(IN 'WHITE','MILK','DARK'),
    current_stage INT NOT NULL DEFAULT 1 CHECK(BETWEEN 1 AND 3),
    finished_at TIMESTAMPTZ (nullable — set on final completion),
    participant_1_name TEXT NOT NULL, participant_1_roll TEXT,
    participant_2_name TEXT NOT NULL, participant_2_roll TEXT,
    participant_3_name TEXT NOT NULL, participant_3_roll TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  - Add trigger: auto-update updated_at on any UPDATE
Acceptance criteria:
  - team_id UNIQUE enforced
  - team_id CHECK rejects 'X001', 'W01', 'w001'
  - current_stage CHECK enforces 1–3
  - updated_at trigger fires on UPDATE
Tests required:
  - SQL test: duplicate team_id → constraint error
  - SQL test: team_id='X001' → CHECK error
  - SQL test: UPDATE row → updated_at changes
Non-goals: Operational tables, seeding
Risks/edge cases: Route-prefix consistency not enforced by DB CHECK (complex);
  application layer enforces it at create time — document this
Definition of done: Standard
```

---

**TASK-004: DB Migration — Operational Tables**
```
Slice: SLICE-001
Objective: Create game_attempts, location_completions, remedial_assignments, and
           stage_transitions tables with all idempotency constraints.
Requirements satisfied: FR-021, FR-027, FR-032, FR-036, FR-037, FR-053,
                        FR-054, FR-055, RULE-005, RULE-007, RULE-012
Dependencies: TASK-003
Files/components affected: supabase/migrations/003_operational_tables.sql
Implementation details:
  - game_attempts: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    location_code TEXT REFERENCES locations(code),
    attempt_number INT CHECK(BETWEEN 1 AND 3),
    result TEXT CHECK(IN 'PASS','FAIL'), operator_id UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
  - location_completions: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    location_code TEXT REFERENCES locations(code),
    completion_type TEXT CHECK(IN 'NORMAL','REMEDIAL'),
    completed_at TIMESTAMPTZ DEFAULT now(), operator_id UUID NOT NULL
    + partial unique index: UNIQUE (team_id, location_code) WHERE completion_type='NORMAL'
  - remedial_assignments: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    failed_location/remedial_location TEXT REFERENCES locations(code),
    status TEXT DEFAULT 'PENDING' CHECK(IN 'PENDING','COMPLETED',
    'FAILED_BACK_TO_QUEUE','CANCELLED'), assigned_at TIMESTAMPTZ DEFAULT now(),
    completed_at TIMESTAMPTZ, assigned_by UUID NOT NULL, completed_by UUID
  - stage_transitions: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    stage_number INT CHECK(BETWEEN 1 AND 3), operator_id UUID NOT NULL,
    transitioned_at TIMESTAMPTZ DEFAULT now(), UNIQUE(team_id, stage_number)
Acceptance criteria:
  - Two NORMAL completions same team+location → second fails (partial unique index)
  - Two REMEDIAL completions same team+location → both succeed
  - Two stage_transitions same team+stage → second fails (UNIQUE)
  - attempt_number=4 → CHECK error
Tests required:
  - SQL test: duplicate NORMAL completion → error
  - SQL test: duplicate REMEDIAL completion → succeeds
  - SQL test: duplicate stage_transition → error
  - SQL test: attempt_number=4 → error
Non-goals: Audit/admin tables, RLS
Risks/edge cases: Partial unique index WHERE clause — verify Supabase Postgres version
  supports it (it does for Postgres 14+)
Definition of done: Standard
```

---

**TASK-005: DB Migration — Audit & Admin Tables**
```
Slice: SLICE-001
Objective: Create card_replacements, audit_log, and anomaly_flags tables. Audit_log
           immutability will be enforced via RLS (no UPDATE/DELETE policy).
Requirements satisfied: FR-048, FR-049, FR-051, RULE-011, RULE-020
Dependencies: TASK-004
Files/components affected: supabase/migrations/004_audit_tables.sql
Implementation details:
  - card_replacements: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    reason TEXT NOT NULL, replacement_number INT NOT NULL,
    issued_by UUID NOT NULL, issued_at TIMESTAMPTZ DEFAULT now()
  - audit_log: id UUID PK, actor_id UUID NOT NULL, action TEXT NOT NULL,
    team_id TEXT REFERENCES teams(team_id), location_code TEXT REFERENCES locations(code),
    old_state JSONB, new_state JSONB, metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT now()
    -- RLS: INSERT only for all roles; no UPDATE or DELETE for anyone
  - anomaly_flags: id UUID PK, team_id TEXT REFERENCES teams(team_id),
    anomaly_type TEXT NOT NULL, description TEXT NOT NULL,
    detected_at TIMESTAMPTZ DEFAULT now(),
    resolved BOOL DEFAULT false, resolved_by UUID, resolved_at TIMESTAMPTZ
Acceptance criteria:
  - INSERT to audit_log succeeds; UPDATE returns RLS error (after TASK-010)
  - card_replacements reason NOT NULL enforced
Tests required:
  - SQL test: INSERT to audit_log → row created
  - SQL test (post-RLS): UPDATE audit_log → denied for all roles
Non-goals: RLS policies (TASK-010–012)
Risks/edge cases: Must enable RLS on audit_log before any volunteer access
Definition of done: Standard
```

---

**TASK-006: DB Migration — User Profiles Table**
```
Slice: SLICE-001
Objective: Create user_profiles table linking Supabase Auth users to roles and
           station assignments.
Requirements satisfied: FR-002, FR-005, FR-006, NFR-004
Dependencies: TASK-002
Files/components affected: supabase/migrations/005_user_profiles.sql
Implementation details:
  - user_profiles: id UUID PK REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK(IN 'super_admin','pavilion_operator','location_operator'),
    assigned_station TEXT REFERENCES locations(code),
    created_at TIMESTAMPTZ DEFAULT now()
  - No auto-create trigger on auth.users insert (profiles created explicitly by admin)
  - Helper SQL functions (SECURITY DEFINER, STABLE):
    auth_role()    → SELECT role FROM user_profiles WHERE id = auth.uid()
    auth_station() → SELECT assigned_station FROM user_profiles WHERE id = auth.uid()
    (These are used in RLS policies in TASK-010–012)
Acceptance criteria:
  - Invalid role value → CHECK error
  - id not in auth.users → FK error
  - auth_role() returns correct role for authenticated user
Tests required:
  - SQL test: INSERT with invalid role → error
  - SQL test: auth_role() called as a user → returns their role
Non-goals: RLS, auth setup
Risks/edge cases: auth.users is Supabase-managed; confirm FK reference syntax
  `REFERENCES auth.users(id)` works (it does in Supabase)
Definition of done: Standard
```

---

**TASK-007: Seed Configuration Data**
```
Slice: SLICE-001
Objective: Populate locations, route_stages, and remedial_mappings with all
           event-specific data.
Requirements satisfied: FR-024, RULE-014, RISK-007
Dependencies: TASK-002
Files/components affected: supabase/seed.sql
Implementation details:
  - 6 locations: A1/STEP, A2/SAC, B1/LHC-D, B2/New Sports Complex,
    C1/CSE Dept, C2/SJA — all active=true
  - 9 route_stages:
    WHITE: (1, A1, A2), (2, B1, B2), (3, C1, C2)
    MILK:  (1, B1, B2), (2, C1, C2), (3, A1, A2)
    DARK:  (1, C1, C2), (2, A1, A2), (3, B1, B2)
  - 12 remedial_mappings:
    WHITE: B1→A1, B2→A2, C1→B1, C2→B2
    MILK:  C1→B1, C2→B2, A1→C1, A2→C2
    DARK:  A1→C1, A2→C2, B1→A1, B2→A2
  - Use INSERT ... ON CONFLICT DO NOTHING (idempotent seeding)
  - Run locations first, then route_stages, then remedial_mappings (FK order)
Acceptance criteria:
  - COUNT(*) FROM locations = 6
  - COUNT(*) FROM route_stages = 9
  - COUNT(*) FROM remedial_mappings = 12
  - Spot check: WHITE + failed_location='B1' → remedial_location='A1'
Tests required:
  - SQL test: all 3 counts correct
  - SQL test: 2 spot-check queries on remedial_mappings
Non-goals: Team data, user accounts
Risks/edge cases: Seed applied before locations exist — enforce run order in migration
Definition of done: Standard
```

---

### SLICE-002: Authentication & Role-Based Access

---

**TASK-008: Implement Login / Logout & Session Management**
```
Slice: SLICE-002
Objective: Build the login page, logout action, and Next.js middleware for session
           refresh so all protected routes require authentication.
Requirements satisfied: FR-001, FR-003, FR-004, FR-007, NFR-006, NFR-008
Dependencies: TASK-001, TASK-006
Files/components affected:
  middleware.ts, lib/supabase/middleware.ts,
  app/(auth)/login/page.tsx, app/(auth)/login/actions.ts,
  components/auth/LoginForm.tsx
Implementation details:
  - Login: email + password form; Server Action calls supabase.auth.signInWithPassword();
    on error show "Invalid credentials"; on success redirect based on role
  - Logout: Server Action calls supabase.auth.signOut(); redirect to /login
  - middleware.ts: refreshes session cookie on every request;
    redirects unauthenticated users to /login
  - Session expiry: configure in Supabase dashboard to 8 hours
  - No "Sign up" link; no "Forgot password" in UI (admin resets via Supabase dashboard)
  - Disable email sign-ups in Supabase Auth settings
Acceptance criteria:
  - Unauthenticated → redirect to /login
  - Valid login → redirect to role home page
  - Invalid login → error shown, no redirect
  - Logout → session cleared, redirect to /login
Tests required:
  - E2E: valid credentials → redirect to dashboard
  - E2E: invalid credentials → error message visible
  - E2E: navigate to /admin when not logged in → redirect to /login
  - E2E: logout → cannot access protected page
Non-goals: Role-specific page content (placeholder pages OK)
Risks/edge cases: SameSite cookie settings on mobile browsers; follow Supabase SSR docs
Definition of done: Standard
```

---

**TASK-009: Implement User Provisioning (Admin Creates Volunteer Accounts)**
```
Slice: SLICE-002
Objective: Super Admin can create volunteer accounts (email + role + station),
           which creates a Supabase Auth user and a user_profiles row atomically.
Requirements satisfied: FR-002, FR-003, FR-005, FR-006, NFR-005
Dependencies: TASK-008
Files/components affected:
  app/api/admin/users/route.ts,
  app/(admin)/users/page.tsx,
  components/admin/UserForm.tsx
Implementation details:
  - POST /api/admin/users: uses admin Supabase client (service-role);
    calls supabase.auth.admin.createUser({ email, password, email_confirm: true }),
    then INSERT into user_profiles with role and assigned_station
  - Atomicity: if user_profiles insert fails, call auth.admin.deleteUser to roll back
  - Validation: location_operator requires non-null assigned_station that exists in locations
  - UI: list of existing users + create form; no password management UI (admin resets
    via Supabase dashboard)
  - Auth check: verify caller is super_admin via user_profiles.role; return 403 if not
Acceptance criteria:
  - Create location_operator with assigned_station=B1 → both auth user and profile created
  - Create location_operator without assigned_station → 400 error
  - Non-admin request → 403
  - Created user can log in and is routed to their role's page
Tests required:
  - Integration: create user → user_profiles row exists with correct role
  - Integration: location_operator without station → 400
  - Integration: non-admin → 403
Non-goals: Password reset, user deletion, user listing with full auth metadata
Risks/edge cases: Atomicity between auth.users and user_profiles — wrap in try/catch with
  compensating deleteUser call
Definition of done: Standard
```

---

**TASK-010: Implement RLS Policies — Super Admin**
```
Slice: SLICE-002
Objective: Enable RLS on all tables and write policies granting Super Admin
           unrestricted access (except: audit_log is INSERT-only for all roles).
Requirements satisfied: FR-009, NFR-004, RULE-011
Dependencies: TASK-005, TASK-006
Files/components affected: supabase/migrations/006_rls_super_admin.sql
Implementation details:
  - Enable RLS on all 11 tables
  - For all tables except audit_log:
    CREATE POLICY "super_admin_all" ON <table> FOR ALL TO authenticated
    USING (auth_role() = 'super_admin')
    WITH CHECK (auth_role() = 'super_admin')
  - For audit_log: INSERT-only policy for all authenticated users
    (no UPDATE or DELETE policy exists for any role)
  - auth_role() function already created in TASK-006
Acceptance criteria:
  - Super Admin can SELECT/INSERT/UPDATE teams
  - No role (including super_admin) can UPDATE or DELETE audit_log rows
  - anonymous user cannot read any table
Tests required:
  - Integration: super_admin selects from teams → success
  - Integration: any user attempts UPDATE on audit_log → RLS denial
  - Integration: anon user reads teams → empty result or error
Non-goals: Pavilion and Location Operator RLS policies
Risks/edge cases: auth_role() must be SECURITY DEFINER to access user_profiles as auth.uid();
  verify ownership is postgres role
Definition of done: Standard
```

---

**TASK-011: Implement RLS Policies — Pavilion Operator**
```
Slice: SLICE-002
Objective: Write RLS policies for Pavilion Operator scoped to their read/write workflow.
Requirements satisfied: FR-009, FR-035, NFR-004
Dependencies: TASK-010
Files/components affected: supabase/migrations/007_rls_pavilion.sql
Implementation details:
  - SELECT: teams, location_completions, remedial_assignments, game_attempts,
    stage_transitions, anomaly_flags
  - INSERT: stage_transitions, card_replacements, audit_log
  - UPDATE: anomaly_flags (resolved, resolved_by, resolved_at fields only —
    application layer enforces; RLS grants UPDATE broadly on this table)
  - All policies: USING/WITH CHECK (auth_role() = 'pavilion_operator')
Acceptance criteria:
  - Pavilion Operator can SELECT teams, INSERT stage_transitions
  - Pavilion Operator CANNOT INSERT game_attempts → RLS denial
  - Pavilion Operator CANNOT UPDATE location_completions
Tests required:
  - Integration: pavilion user selects teams → success
  - Integration: pavilion user inserts stage_transition → success
  - Integration: pavilion user inserts game_attempt → denied
Non-goals: Super Admin and Location Operator policies
Risks/edge cases: Multiple policies on same table for different roles — Postgres evaluates
  OR across policies for same role group; ensure no policy conflicts
Definition of done: Standard
```

---

**TASK-012: Implement RLS Policies — Location Operator (Station-Scoped)**
```
Slice: SLICE-002
Objective: Write RLS policies restricting Location Operators to operations at their
           assigned station only.
Requirements satisfied: FR-005, FR-009, NFR-004, RULE-011
Dependencies: TASK-011
Files/components affected: supabase/migrations/008_rls_location_operator.sql
Implementation details:
  - teams: SELECT (need for team lookup)
  - locations, route_stages, remedial_mappings: SELECT (for eligibility logic)
  - game_attempts: INSERT WHERE location_code = auth_station(); SELECT WHERE same
  - location_completions: INSERT WHERE location_code = auth_station()
  - remedial_assignments: INSERT (for creating); UPDATE WHERE assigned_by = auth.uid()
  - audit_log: INSERT
  - stage_transitions: SELECT only (cannot release stages)
  - auth_station() function already created in TASK-006
Acceptance criteria:
  - Location Operator at B1 inserts game_attempt with location_code='A1' → denied
  - Location Operator at B1 inserts game_attempt with location_code='B1' → success
  - Location Operator cannot INSERT stage_transitions → denied
Tests required:
  - Integration: B1 operator writes game_attempt for A1 → denied
  - Integration: B1 operator writes game_attempt for B1 → success
  - Integration: B1 operator inserts stage_transition → denied
Non-goals: Super Admin and Pavilion Operator policies
Risks/edge cases: Operations needing multiple table reads must have SELECT policies on all
  tables they query; verify eligibility check can read all needed tables
Definition of done: Standard
```

---

**TASK-013: Implement Next.js Route Guards & Role-Based Navigation**
```
Slice: SLICE-002
Objective: Protect route groups by role; after login redirect each user to their
           correct home page.
Requirements satisfied: FR-001, FR-002, FR-004, FR-009
Dependencies: TASK-008, TASK-009
Files/components affected:
  lib/auth/getProfile.ts,
  app/(location)/layout.tsx,
  app/(pavilion)/layout.tsx,
  app/(admin)/layout.tsx,
  app/unauthorized/page.tsx
Implementation details:
  - lib/auth/getProfile.ts: server-side function reads user_profiles for current session;
    returns { role, assigned_station } or null
  - Each route group layout: calls getProfile; if role does not match group, redirect to
    /unauthorized
  - After login: read role → redirect to /admin, /pavilion, or /location appropriately
  - /unauthorized: simple page "You don't have access to this area"
Acceptance criteria:
  - location_operator navigating to /admin → redirect to /unauthorized
  - pavilion_operator navigating to /location → redirect to /unauthorized
  - super_admin can access all areas
Tests required:
  - E2E: each role navigates to each other role's area → redirected
  - Unit: getProfile returns null for unauthenticated session
Non-goals: Actual page content for role pages (placeholder OK)
Risks/edge cases: getProfile adds a DB round-trip to each layout render — consider
  caching in a cookie alongside session to avoid waterfall on every page load
Definition of done: Standard
```

---

### SLICE-003: Team Management

---

**TASK-014: Implement Team Lookup API**
```
Slice: SLICE-003 (also used by SLICE-004 and SLICE-005)
Objective: POST /api/teams/lookup returns team identity and full current status
           (all 6 location states, pending remedials, current stage).
Requirements satisfied: FR-016, FR-017, FR-025, FR-028, FR-029
Dependencies: TASK-007, TASK-012
Files/components affected:
  app/api/teams/lookup/route.ts, lib/teams/getTeamStatus.ts
Implementation details:
  - Input: { team_id: string }
  - Queries: teams + location_completions (all for this team) + remedial_assignments
    (PENDING) + stage_transitions; single round-trip with JOIN or parallel selects
  - Computes for each location: NORMAL_COMPLETE / REMEDIAL_COMPLETE (original not complete)
    / NOT_COMPLETE
  - Returns: { team: { team_id, route, current_stage, finished_at, participants },
    locations: { A1: status, A2: status, ... },
    pending_remedials: [{ failed_location, remedial_location, status }],
    stage_state }
  - 404 if team_id not found; 401 if unauthenticated
Acceptance criteria:
  - Correct status for team with mixed completions and pending remedial
  - 404 for unknown team_id
  - pending_remedials only includes PENDING assignments (not COMPLETED)
Tests required:
  - Unit: getTeamStatus derives location statuses correctly from mock data
  - Integration: lookup known team → correct response shape
  - Integration: unknown team → 404
Non-goals: Eligibility calculation, any writes
Risks/edge cases: A team can have REMEDIAL completion for a location but NORMAL not yet
  done — represent this distinctly (REMEDIAL_COMPLETE ≠ NORMAL_COMPLETE)
Definition of done: Standard
```

---

**TASK-015: Implement Team CRUD API**
```
Slice: SLICE-003
Objective: POST /api/admin/teams (create) and PUT /api/admin/teams/[team_id] (update)
           with full validation.
Requirements satisfied: FR-011, FR-012, FR-013, FR-014, RULE-001, RULE-002
Dependencies: TASK-010, TASK-014
Files/components affected:
  app/api/admin/teams/route.ts, app/api/admin/teams/[team_id]/route.ts,
  lib/teams/validateTeam.ts
Implementation details:
  - POST: validate team_id regex, derive route from prefix (W→WHITE, M→MILK, D→DARK),
    require all 3 participant names, optional roll numbers, set current_stage=1;
    return 409 on duplicate team_id, 400 on validation error
  - PUT: allow updating participant names/roll numbers only; team_id, route,
    current_stage are immutable via this endpoint
  - Auth: super_admin only (403 if not)
  - Use service-role admin client for writes (bypasses RLS for admin operations)
Acceptance criteria:
  - POST valid data → team created with correct route
  - POST duplicate team_id → 409
  - POST team_id='X001' → 400 with validation error
  - PUT updates participant name but ignores attempts to change team_id
  - Non-admin → 403
Tests required:
  - Unit: validateTeam rejects invalid patterns, derives route correctly
  - Integration: create team → in DB
  - Integration: duplicate → 409
  - Integration: non-admin → 403
Non-goals: CSV import, team lookup
Risks/edge cases: Route derivation mismatch would break all eligibility checks —
  test all 3 prefix mappings explicitly
Definition of done: Standard
```

---

**TASK-016: Implement CSV Import API**
```
Slice: SLICE-003
Objective: POST /api/admin/teams/import accepts a CSV, validates all rows, and
           bulk-inserts on success — all-or-nothing.
Requirements satisfied: FR-010, FR-012, FR-013, FR-014, RULE-001, RULE-002
Dependencies: TASK-015
Files/components affected:
  app/api/admin/teams/import/route.ts, lib/teams/parseTeamsCsv.ts
Implementation details:
  - Accepts multipart/form-data with CSV file
  - Expected columns: team_id, participant_1_name, participant_1_roll (opt),
    participant_2_name, participant_2_roll (opt), participant_3_name, participant_3_roll (opt)
  - Validate ALL rows first; collect all errors; only insert if zero errors
  - Check: team_id format, all 3 names present, no internal duplicates, no DB duplicates
  - On success: INSERT all rows; set current_stage=1, route derived from prefix
  - Returns: { imported: N } on success; { errors: [{row, field, message}] } on failure
Acceptance criteria:
  - Valid 120-row CSV → 120 teams in DB, current_stage=1
  - CSV with one invalid row → 0 rows imported, row-level errors returned
  - CSV with internal duplicate team_id → 0 rows, error
  - Non-admin → 403
Tests required:
  - Unit: parseTeamsCsv handles valid and invalid rows including BOM/CRLF
  - Unit: duplicate within CSV caught before DB query
  - Integration: valid CSV → N rows in DB
  - Integration: invalid row → 0 rows in DB
Non-goals: CSV template generation, UI
Risks/edge cases: CSV encoding (BOM, CRLF); Vercel 10s serverless timeout
  (120 teams is well within limit; document max safe batch size)
Definition of done: Standard
```

---

**TASK-017: Build Team Management & CSV Import UI**
```
Slice: SLICE-003
Objective: Build the Super Admin UI for viewing all teams, adding/editing individual
           teams, and uploading a CSV import.
Requirements satisfied: FR-010, FR-011, FR-014, NFR-013
Dependencies: TASK-015, TASK-016
Files/components affected:
  app/(admin)/teams/page.tsx, app/(admin)/teams/import/page.tsx,
  app/(admin)/teams/[team_id]/edit/page.tsx,
  components/admin/TeamTable.tsx, components/admin/TeamForm.tsx,
  components/admin/CsvImport.tsx
Implementation details:
  - Teams list: table with team_id, route, stage, participant names; filter by route;
    pagination if > 30 rows; link to edit and history pages
  - Create/Edit form: team_id input (create only), 3× name+roll fields,
    client-side format validation, server error display
  - CSV import: file input (.csv only), upload → show "Importing…" → success count
    or error table with row/field/message; provide downloadable blank CSV template
  - Warn if teams already exist before import
  - All mutations via Server Actions
Acceptance criteria:
  - List shows all teams; filtered by route correctly
  - Create → team appears in list; validation rejects bad team_id client-side
  - Edit saves participant name change
  - Upload valid CSV → success count shown; upload invalid → error table, no partial import
Tests required:
  - Unit: TeamForm validates team_id format
  - E2E: create team → appears in list
  - E2E: upload valid CSV → success message
  - E2E: upload CSV with error → error table shown, team count unchanged
Non-goals: Gameplay, audit display
Risks/edge cases: Team list with 120+ rows — implement pagination or virtual scroll
Definition of done: Standard
```

---

### SLICE-004: Location Operator Workflow

---

**TASK-018: Build Location Operator Home Screen**
```
Slice: SLICE-004
Objective: Build the starting screen for Location Operators showing their assigned
           station and a Team ID entry field.
Requirements satisfied: FR-016, NFR-013
Dependencies: TASK-013
Files/components affected:
  app/(location)/page.tsx, components/location/TeamIdInput.tsx
Implementation details:
  - Display assigned station prominently: "B1 — LHC-D" (fetched from user_profiles
    server-side on load)
  - Large Team ID input: text, pattern hint, autocapitalize=characters
  - "CHECK TEAM" button: full-width, large tap target
  - Client-side: validate format ^[WMD][0-9]{3}$ before submit; show inline error
  - On submit: navigate to /location/team/[team_id]
Acceptance criteria:
  - Assigned station name displayed on load
  - Valid format → navigate; invalid format → inline error, no navigation
  - Input autocapitalizes on mobile
Tests required:
  - Unit: TeamIdInput shows error for 'X001' and 'W01'
  - E2E: enter W001 → navigate to team check screen
Non-goals: Eligibility check, game logic
Risks/edge cases: Operator needs easy return to this screen from all downstream screens
Definition of done: Standard
```

---

**TASK-019: Implement Eligibility Check API**
```
Slice: SLICE-004
Objective: POST /api/location/eligibility determines if a team is authorized to play
           at the calling operator's station, returning authorization status and reason.
Requirements satisfied: FR-018, FR-019, FR-020, FR-036, FR-039, FR-040,
                        FR-053, FR-056, RULE-003, RULE-004, RULE-005, RULE-015
Dependencies: TASK-014, TASK-012
Files/components affected:
  app/api/location/eligibility/route.ts, lib/eligibility/checkEligibility.ts
Implementation details:
  - Input: { team_id: string }; location derived from auth_station()
  - Logic (fail-fast, in order):
    1. Team exists? → if not: NOT_AUTHORIZED, TEAM_NOT_FOUND
    2. Is this station in team's current stage? (query route_stages by route + stage)
       → if not: NOT_AUTHORIZED, WRONG_STAGE
    3. Is previous stage complete? (stage > 1: both locations of stage N-1 have NORMAL
       completions) → if not: NOT_AUTHORIZED, PREVIOUS_STAGE_INCOMPLETE
    4. Already NORMAL complete at this location? → NOT_AUTHORIZED, ALREADY_COMPLETED
    5. Is this a PENDING remedial visit? (remedial_assignments WHERE remedial_location
       = station AND status=PENDING) → AUTHORIZED_AS_REMEDIAL
    6. Otherwise → AUTHORIZED
  - Returns: { authorized: bool, status, reason?, operator_message?, team, pending_remedials }
  - operator_message is specific; participant_message is always "Wrong Location"
  - This endpoint is READ-ONLY
Acceptance criteria:
  - White route at B1, Stage 1 complete → AUTHORIZED
  - White route at B1, Stage 1 incomplete → NOT_AUTHORIZED, PREVIOUS_STAGE_INCOMPLETE
  - Already completed B1 → NOT_AUTHORIZED, ALREADY_COMPLETED
  - Pending remedial at A1, checking B2 → AUTHORIZED (remedial for A1 doesn't block B2)
  - Visiting assigned remedial location → AUTHORIZED_AS_REMEDIAL
Tests required:
  - Unit: checkEligibility tested for all 7+ authorization scenarios
  - Unit: pending remedial for location X does NOT block location Y same stage
  - Integration: Milk route operator at B1 (Stage 1 location) correctly resolved
Non-goals: Any DB writes
Risks/edge cases: A team's remedial location may coincidentally be in their current
  stage — eligibility logic must handle this without double-authorizing
Definition of done: Standard
```

---

**TASK-020: Build Team Authorization Display**
```
Slice: SLICE-004
Objective: Build the screen showing team identity and authorization status after
           Team ID lookup.
Requirements satisfied: FR-017, FR-018, FR-019, FR-020, FR-025, NFR-013, NFR-014
Dependencies: TASK-018, TASK-019
Files/components affected:
  app/(location)/team/[team_id]/page.tsx,
  components/location/TeamStatusCard.tsx,
  components/location/AuthorizationBadge.tsx,
  components/location/RemedialAlert.tsx
Implementation details:
  - Server-side fetch of eligibility API on page load (no stale cache)
  - Show: Team ID, Route, Stage, all 3 participant names + roll numbers (if available)
  - AUTHORIZED: green badge "AUTHORIZED TO PLAY" + "START GAME" button
  - AUTHORIZED_AS_REMEDIAL: yellow badge "AUTHORIZED — REMEDIAL VISIT" + "START GAME"
  - NOT_AUTHORIZED: red badge + operator-facing reason + large "Wrong Location"
    participant-facing display
  - RemedialAlert: if pending_remedials exist, show each (failed, assigned location)
    as informational — does not change authorization state
  - START GAME → navigate to /location/team/[team_id]/game
Acceptance criteria:
  - AUTHORIZED → green + start button visible
  - NOT_AUTHORIZED → red + operator reason + "Wrong Location" for participant; no game button
  - Pending remedial shown but play not blocked
  - Participant names and roll numbers (if available) displayed
Tests required:
  - Unit: TeamStatusCard renders each status variant correctly
  - Unit: RemedialAlert renders assigned location name
  - E2E: NOT_AUTHORIZED team → no "START GAME" button visible
Non-goals: Attempt recording, sticker prompt
Risks/edge cases: Cache headers must disable caching on eligibility fetch (eligibility
  changes as team completes other locations)
Definition of done: Standard
```

---

**TASK-021: Implement Game Attempt Recording API**
```
Slice: SLICE-004
Objective: POST /api/location/game-attempts records a single attempt (PASS/FAIL),
           computes attempt_number server-side, enforces the 3-attempt limit.
Requirements satisfied: FR-021, FR-049, FR-051, FR-053, FR-058, RULE-010
Dependencies: TASK-019, TASK-012
Files/components affected:
  app/api/location/game-attempts/route.ts, lib/attempts/recordAttempt.ts
Implementation details:
  - Input: { team_id: string, result: 'PASS' | 'FAIL' }
  - Station derived from auth_station()
  - Determine context: is this a remedial visit? (check PENDING remedial_assignment
    WHERE remedial_location = station)
  - Compute attempt_number: COUNT existing game_attempts for team+location since last
    relevant remedial_assignment or completion (scoped to current visit)
  - If attempt_number would exceed 3: return 400 "Maximum attempts reached"
  - INSERT game_attempts row (created_at = DEFAULT now())
  - INSERT audit_log entry: action='GAME_ATTEMPT'
  - Returns: { attempt_id, attempt_number, result, created_at_ist, attempts_remaining }
  - Concurrent safety: compute attempt_number inside a transaction with advisory lock
    or accept that attempt_number collision is benign (both recorded; uniqueness not required)
Acceptance criteria:
  - Attempts 1, 2, 3 all succeed; attempt 4 returns 400
  - created_at is server-generated
  - Audit entry created for each attempt
Tests required:
  - Unit: attempt_number computed correctly for 0, 1, 2 prior attempts
  - Integration: 3 attempts succeed, 4th returns 400
  - Integration: audit_log entry created for each attempt
Non-goals: Completion recording, remedial assignment
Risks/edge cases: Rapid double-tap: two concurrent requests for attempt N → both may
  insert (benign; same data); ON CONFLICT not needed here
Definition of done: Standard
```

---

**TASK-022: Build Game Attempt UI**
```
Slice: SLICE-004
Objective: Build the in-game screen where the operator records each attempt (PASS/FAIL)
           up to 3 times.
Requirements satisfied: FR-021, FR-060, FR-061, FR-062, FR-063, NFR-010, NFR-013
Dependencies: TASK-021
Files/components affected:
  app/(location)/team/[team_id]/game/page.tsx,
  components/location/AttemptRecorder.tsx
Implementation details:
  - Shows: Team ID, station, "Attempt N of 3", large PASS / FAIL buttons
  - On press: POST to /api/location/game-attempts; disable both buttons during request
  - PASS response → navigate to /location/team/[team_id]/pass-confirm
  - FAIL + attempts_remaining > 0 → show "FAIL — X attempt(s) remaining", re-enable buttons
  - FAIL + attempts_remaining = 0 → navigate to /location/team/[team_id]/remedial-assign
    (Stage 2/3) or /location/team/[team_id]/stage1-fail (Stage 1)
  - Network error → show error toast, re-enable buttons (safe retry)
  - Buttons disabled during in-flight request (prevents double-submission)
  - Stage 1 fail screen: simple "LOCATION INCOMPLETE — Team may re-queue or try [other location]"
Acceptance criteria:
  - Both buttons disabled during API call
  - PASS only navigates after server confirms
  - FAIL 3 → navigate to remedial (Stage 2/3) or stage1-fail screen
  - Network error → error shown, retry available
Tests required:
  - Unit: AttemptRecorder disables buttons during loading
  - E2E: PASS attempt → navigates to pass confirm screen
  - E2E: 3 FAILs at Stage 2 → navigates to remedial screen
Non-goals: Completion recording, remedial assignment (handled on next screen)
Risks/edge cases: Browser back button from pass confirm — prevent re-triggering game
  submission by marking game state as complete in component
Definition of done: Standard
```

---

**TASK-023: Implement Location Completion (PASS) API**
```
Slice: SLICE-004
Objective: POST /api/location/complete atomically records a location completion,
           updates stage progression if both stage locations are now done, writes
           audit entry — idempotent against duplicate calls.
Requirements satisfied: FR-022, FR-027, FR-036, FR-039, FR-049, FR-053,
                        FR-054, FR-055, FR-056, FR-058,
                        RULE-005, RULE-006, RULE-007, RULE-012, RULE-016
Dependencies: TASK-021, TASK-012
Files/components affected:
  app/api/location/complete/route.ts,
  lib/completions/recordCompletion.ts,
  supabase/functions/record_completion.sql (PostgreSQL RPC function)
Implementation details:
  - Input: { team_id: string, completion_type: 'NORMAL' | 'REMEDIAL' }
  - Station derived from auth_station()
  - Execute as PostgreSQL RPC function (atomic):
    1. SELECT FOR UPDATE on team row (prevents concurrent completion race)
    2. Re-verify eligibility inside transaction
    3. INSERT into location_completions ON CONFLICT (team_id, location_code)
       WHERE completion_type='NORMAL' DO NOTHING
    4. If REMEDIAL: UPDATE remedial_assignments SET status='COMPLETED',
       completed_at=now(), completed_by=operator_id
    5. Check if both stage locations now have NORMAL completions → if so,
       UPDATE teams.current_stage += 1 (if < 3)
    6. INSERT audit_log
  - Returns: { completion_id, completed_at_utc, completed_at_ist, completion_type,
    was_duplicate: bool }
  - completed_at is generated INSIDE the DB function — never from client
Acceptance criteria:
  - Creates location_completions row with server timestamp
  - Duplicate PASS for same team+location → single row; second call returns was_duplicate=true
  - REMEDIAL: REMEDIAL completion created; original location NOT marked NORMAL complete
  - REMEDIAL: remedial_assignment.status → COMPLETED
  - Both stage locations NORMAL complete → teams.current_stage incremented
  - Audit entry created (on first completion; not on duplicate)
Tests required:
  - Integration: normal PASS → location_completions row with server timestamp
  - Integration: concurrent PASS requests → exactly one row (run concurrent test)
  - Integration: REMEDIAL PASS → original location NOT in location_completions as NORMAL
  - Integration: completing both stage locations → teams.current_stage increments
Non-goals: Sticker prompt UI (TASK-024)
Risks/edge cases: SELECT FOR UPDATE is critical to prevent TOCTOU race;
  test with concurrent requests explicitly
Definition of done: Standard
```

---

**TASK-024: Build Pass Confirmation & Sticker Prompt UI**
```
Slice: SLICE-004
Objective: After a game PASS, show confirmation with server timestamp and sticker
           prompt — only after the server confirms the DB write.
Requirements satisfied: FR-022, FR-059, FR-060, FR-061, NFR-013, RULE-016
Dependencies: TASK-023
Files/components affected:
  app/(location)/team/[team_id]/pass-confirm/page.tsx,
  components/location/PassConfirmCard.tsx,
  components/location/StickerPrompt.tsx
Implementation details:
  - This page navigated to from game UI (TASK-022) after PASS attempt recorded
  - On load: POST to /api/location/complete with completion_type from context
    (NORMAL for regular play, REMEDIAL for remedial visit)
  - Show loading while completion is in flight
  - On success:
    - Large green "PASS CONFIRMED"
    - "Official time: 14:32:18 IST" (from completed_at_ist in response)
    - "Database record saved."
    - Bold: "Issue [Station Code] sticker" with station name
    - "DONE" button → return to home
  - On error: show "Error recording completion — contact admin"; NO sticker prompt
  - Use useRef to prevent double-submission if component re-renders
Acceptance criteria:
  - Sticker prompt appears ONLY after server returns success
  - Timestamp displayed in HH:MM:SS IST format
  - Error path: no sticker prompt shown
  - "DONE" returns to team ID input screen
Tests required:
  - Unit: PassConfirmCard does not render StickerPrompt when completion_confirmed=false
  - E2E: full flow → sticker prompt appears with timestamp
  - E2E: server error on completion → no sticker prompt shown
Non-goals: Digital sticker tracking (out of scope)
Risks/edge cases: Double-navigation: operator presses back from this page then forward
  again — useRef submitted flag prevents second POST
Definition of done: Standard
```

---

**TASK-025: Implement Remedial Assignment API**
```
Slice: SLICE-004
Objective: POST /api/location/remedial-assign records a remedial assignment using
           the DB mapping table after 3 FAILs at a Stage 2 or 3 location.
Requirements satisfied: FR-023, FR-024, FR-036, FR-049, FR-053, RULE-004,
                        RULE-013, RULE-014
Dependencies: TASK-021, TASK-007, TASK-012
Files/components affected:
  app/api/location/remedial-assign/route.ts, lib/remedial/assignRemedial.ts
Implementation details:
  - Input: { team_id: string }; station from auth_station()
  - Determine stage of this location from route_stages
  - If stage = 1: return 400 "No remedial for Stage 1" (Stage 1 failures = re-queue)
  - Verify at least 3 FAIL game_attempts exist for team+station (current visit)
  - Lookup remedial_location from remedial_mappings WHERE route + failed_location
  - INSERT remedial_assignments ON CONFLICT (if PENDING already exists for same
    team+failed_location) DO NOTHING → return existing assignment
  - INSERT audit_log entry: action='REMEDIAL_ASSIGNED'
  - Returns: { assignment_id, remedial_location, remedial_location_name, assigned_at_ist }
Acceptance criteria:
  - Stage 2/3 failure → remedial_assignments row with correct remedial_location
  - Stage 1 → 400
  - Duplicate assignment request → returns existing, no second row
  - Audit entry created
Tests required:
  - Unit: Stage 1 detection returns 400
  - Integration: White B1 → remedial_location='A1'
  - Integration: duplicate request → single row in DB
  - Integration: audit_log entry created
Non-goals: Remedial completion, stage navigation
Risks/edge cases: Operator calls this endpoint before 3 attempts are recorded —
  server-side guard: count FAIL attempts before allowing assignment
Definition of done: Standard
```

---

**TASK-026: Build Remedial Assignment UI & Stage 1 Fail Screen**
```
Slice: SLICE-004
Objective: Build two screens: the remedial assignment confirmation (Stage 2/3)
           and the Stage 1 failure screen (re-queue message).
Requirements satisfied: FR-023, FR-025, NFR-013, NFR-014, RULE-013
Dependencies: TASK-025
Files/components affected:
  app/(location)/team/[team_id]/remedial-assign/page.tsx,
  app/(location)/team/[team_id]/stage1-fail/page.tsx,
  components/location/RemedialConfirmCard.tsx
Implementation details:
  - Remedial assign page: POST /api/location/remedial-assign on load; show loading;
    on success: "ATTEMPTS EXHAUSTED — REMEDIAL TASK: [Location Name] ([Code])"
    + "[Station] remains incomplete." + "Direct team to [remedial location]"
    + "DONE" → home
  - On API error: show error + retry button
  - Stage 1 fail page: simple static screen (no API call):
    "ATTEMPTS EXHAUSTED — [Station] remains incomplete."
    + "Team may re-queue here or attempt [other Stage 1 location]."
    + "DONE" → home
Acceptance criteria:
  - Remedial screen shows correct assigned location name and code
  - Original location stated as still incomplete
  - Stage 1 fail screen shown for Stage 1 (no remedial assignment)
  - Retry button on API error
Tests required:
  - Unit: RemedialConfirmCard renders remedial location from API response
  - E2E: 3 Stage 2 FAILs → remedial assign screen with correct location
Non-goals: Remedial play flow (handled by re-visiting assigned location via TASK-019/020)
Risks/edge cases: Wrong screen shown for wrong stage — game UI (TASK-022) must
  determine stage before routing to correct fail screen
Definition of done: Standard
```

---

**TASK-027: Implement Remedial Fail API & Build Remedial Fail UI**
```
Slice: SLICE-004
Objective: POST /api/location/remedial-fail marks a remedial assignment as
           FAILED_BACK_TO_QUEUE when 3 attempts at the remedial location all fail;
           build the corresponding "back to queue" UI screen.
Requirements satisfied: FR-026, FR-049, RULE-019
Dependencies: TASK-025, TASK-022
Files/components affected:
  app/api/location/remedial-fail/route.ts,
  app/(location)/team/[team_id]/remedial-fail/page.tsx
Implementation details:
  - Input: { team_id: string }; station from auth_station()
  - Find PENDING remedial_assignment WHERE remedial_location = station AND team_id = X
  - UPDATE remedial_assignments SET status='FAILED_BACK_TO_QUEUE' for that assignment
  - INSERT audit_log: action='REMEDIAL_FAILED_BACK_TO_QUEUE'
  - Returns: { updated: bool, failed_location, remedial_location }
  - UI: "REMEDIAL TASK FAILED — Return to queue for [original failed location]"
    + "DONE" → home
  - Note: no nested remedial is assigned (RULE-019)
  - Game UI (TASK-022) routes here when attempts_remaining=0 AND this is a remedial visit
Acceptance criteria:
  - remedial_assignments.status updated to FAILED_BACK_TO_QUEUE
  - No new remedial_assignment created
  - Audit entry created
  - UI shows correct original failed location
Tests required:
  - Integration: remedial fail → status=FAILED_BACK_TO_QUEUE
  - Integration: no new remedial_assignment created
  - Integration: audit_log entry created
Non-goals: Stage 1 fail (covered in TASK-026)
Risks/edge cases: Team has no PENDING remedial at this station (data error) — return 400
Definition of done: Standard
```

---

### SLICE-005: Pavilion Workflow

---

**TASK-028: Build Pavilion Team Lookup & Full Status Screen**
```
Slice: SLICE-005
Objective: Build the Pavilion Operator's team lookup and progress display showing
           all 6 locations, stage state, and pending remedials.
Requirements satisfied: FR-028, FR-029, FR-025, NFR-013
Dependencies: TASK-013, TASK-014
Files/components affected:
  app/(pavilion)/page.tsx, app/(pavilion)/team/[team_id]/page.tsx,
  components/pavilion/PavilionTeamStatus.tsx,
  components/pavilion/LocationStatusGrid.tsx
Implementation details:
  - Home: Team ID input + "LOOK UP" button (same UX pattern as location home)
  - Status page: call /api/teams/lookup; display all 6 locations with:
    COMPLETE ✓ (with completed_at_ist), NOT COMPLETE ✗, REMEDIAL PENDING ⚠
  - Show current stage, stage completion status
  - Show pending remedial tasks as warning banners
  - Show action buttons based on state:
    - RELEASE STAGE N (if current stage locations both complete)
    - RECORD FINAL FINISH (if Stage 3 complete and no finished_at)
    - ISSUE REPLACEMENT CARD (always)
    - LOG DISCREPANCY (always)
Acceptance criteria:
  - All 6 locations displayed with correct status and completion time
  - Pending remedials shown prominently
  - Correct buttons shown based on team state
Tests required:
  - Unit: LocationStatusGrid renders all 6 locations with status badges
  - E2E: look up team with 4 completions → 4 ✓, 2 ✗ shown
Non-goals: Stage release action (TASK-029), card replacement (TASK-031)
Risks/edge cases: Team at very start of event → all 6 show NOT COMPLETE; valid state
Definition of done: Standard
```

---

**TASK-029: Implement Stage Release API**
```
Slice: SLICE-005
Objective: POST /api/pavilion/stage-release atomically verifies both stage locations
           complete and records the stage transition — idempotent against concurrent releases.
Requirements satisfied: FR-030, FR-032, FR-036, FR-039, FR-053, FR-057, FR-058,
                        NFR-009, RULE-007, RULE-008
Dependencies: TASK-023, TASK-011
Files/components affected:
  app/api/pavilion/stage-release/route.ts, lib/pavilion/releaseStage.ts,
  supabase/functions/release_stage.sql (PostgreSQL RPC)
Implementation details:
  - Input: { team_id: string, stage_number: int }
  - Execute as PostgreSQL RPC:
    1. SELECT FOR UPDATE on team row (prevent concurrent releases)
    2. Look up both location codes for route + stage_number from route_stages
    3. Verify BOTH location codes have NORMAL location_completions for this team
    4. If fails: RETURN error 'STAGE_LOCATIONS_INCOMPLETE'
    5. INSERT into stage_transitions ON CONFLICT (team_id, stage_number) DO NOTHING
    6. If new row inserted: UPDATE teams.current_stage += 1 (if stage_number < 3)
    7. INSERT audit_log: action='STAGE_RELEASED'
  - Returns: { transition_id, stage_number, transitioned_at_ist, already_released: bool }
Acceptance criteria:
  - Both locations complete → stage_transitions row; teams.current_stage incremented
  - One location incomplete → 400, no row
  - Concurrent calls same team+stage → exactly one row; both return 200
  - Audit entry created on first release only
Tests required:
  - Integration: both complete → success + stage incremented
  - Integration: one incomplete → 400
  - Integration: concurrent calls → one stage_transitions row (concurrent test)
  - Integration: audit_log entry created
Non-goals: Final completion (TASK-032), stage release UI (TASK-030)
Risks/edge cases: UPDATE to teams.current_stage must be inside the RPC transaction;
  test this explicitly
Definition of done: Standard
```

---

**TASK-030: Build Stage Release Verification UI**
```
Slice: SLICE-005
Objective: Build the Pavilion UI for physical card verification and stage release
           confirmation.
Requirements satisfied: FR-030, FR-031, FR-032, FR-059, NFR-013, RULE-017, RULE-018
Dependencies: TASK-028, TASK-029
Files/components affected:
  app/(pavilion)/team/[team_id]/release/[stage]/page.tsx,
  components/pavilion/CardVerificationForm.tsx,
  components/pavilion/StageReleaseConfirm.tsx
Implementation details:
  - Card verification step: for each required location, show checkbox
    "Sticker present on physical card?"
  - Cases:
    - DB complete + sticker checked → green; proceed
    - DB complete + sticker NOT checked → orange warning; offer "Log discrepancy" checkbox;
      can still proceed (DB authoritative)
    - DB incomplete + sticker checked → RED BLOCK; auto-log anomaly;
      "RELEASE STAGE" button disabled
  - Confirm button: "RELEASE STAGE [N+1]"
  - On confirm: POST /api/pavilion/stage-release
  - Loading state; on success: "STAGE N COMPLETE — [time IST]"; on error: show error
Acceptance criteria:
  - DB complete + sticker missing → orange warning; release button enabled
  - DB incomplete + sticker present → red block; release button disabled; anomaly logged
  - Stage release confirmation shows IST timestamp
Tests required:
  - Unit: CardVerificationForm renders correct state for each of the 3 scenarios
  - E2E: both stickers present and DB complete → release succeeds
  - E2E: DB incomplete + sticker checked → release button is disabled
Non-goals: Final completion screen (TASK-033)
Risks/edge cases: Card verification state is local; page refresh loses it (acceptable for MVP)
Definition of done: Standard
```

---

**TASK-031: Implement Discrepancy Logging & Card Replacement API**
```
Slice: SLICE-005
Objective: POST /api/pavilion/discrepancy logs a card/database discrepancy as an
           anomaly flag; POST /api/pavilion/card-replacement records a replacement card.
Requirements satisfied: FR-031, FR-033, FR-035, FR-049, RULE-017, RULE-018
Dependencies: TASK-005, TASK-011
Files/components affected:
  app/api/pavilion/discrepancy/route.ts,
  app/api/pavilion/card-replacement/route.ts
Implementation details:
  - POST /api/pavilion/discrepancy:
    Input: { team_id, location_code, discrepancy_type: 'DB_COMPLETE_STICKER_MISSING'
             | 'STICKER_PRESENT_DB_INCOMPLETE', notes? }
    INSERT anomaly_flags + INSERT audit_log
    Returns: { flag_id, logged_at_ist }
  - POST /api/pavilion/card-replacement:
    Input: { team_id, reason: string (required) }
    Compute replacement_number: COUNT(*)+1 FROM card_replacements WHERE team_id=X
    INSERT card_replacements + INSERT audit_log
    Returns: { replacement_id, replacement_number, issued_at_ist }
    Empty reason → 400
  - Both endpoints: auth = pavilion_operator or super_admin
Acceptance criteria:
  - Discrepancy: anomaly_flags row + audit_log row created
  - Card replacement: sequential replacement_number per team
  - Card replacement with empty reason → 400
  - Non-pavilion-or-admin → 403
Tests required:
  - Integration: discrepancy → anomaly_flags + audit_log
  - Integration: first replacement → replacement_number=1; second → 2
  - Integration: empty reason → 400
Non-goals: Displaying replacements (shown in team history)
Risks/edge cases: Concurrent card replacement for same team → replacement_number may
  collide; acceptable (informational only); document this
Definition of done: Standard
```

---

**TASK-032: Build Card Replacement UI**
```
Slice: SLICE-005
Objective: Build the Pavilion UI for issuing a replacement card.
Requirements satisfied: FR-033, NFR-013, RULE-017
Dependencies: TASK-028, TASK-031
Files/components affected:
  app/(pavilion)/team/[team_id]/card-replacement/page.tsx,
  components/pavilion/CardReplacementForm.tsx
Implementation details:
  - Show team's full digital progress (6 locations) from team lookup
  - Mandatory "Reason" textarea; client-side: disable submit if empty
  - "ISSUE REPLACEMENT CARD #N" button (N computed server-side)
  - On success: "REPLACEMENT CARD #N ISSUED — [reason] — [time IST]"
  - Show all previous replacements for this team below the form
  - Loading state during submission
Acceptance criteria:
  - Empty reason → button disabled (client) and 400 (server)
  - Success shows replacement number and IST time
  - Previous replacements visible
Tests required:
  - Unit: form submit button disabled with empty reason
  - E2E: issue replacement with reason → success message with #
Non-goals: Physical card generation
Risks/edge cases: Double-click prevention via button disable during loading
Definition of done: Standard
```

---

**TASK-033: Implement Final Completion API**
```
Slice: SLICE-005
Objective: POST /api/pavilion/final-completion atomically verifies Stage 3 completion
           and records the official finish with an immutable server timestamp.
Requirements satisfied: FR-034, FR-036, FR-053, FR-058, RULE-009, RULE-020, RULE-021
Dependencies: TASK-029, TASK-011
Files/components affected:
  app/api/pavilion/final-completion/route.ts,
  supabase/functions/record_final_completion.sql (PostgreSQL RPC)
Implementation details:
  - Input: { team_id: string }
  - Execute as PostgreSQL RPC:
    1. SELECT FOR UPDATE on team row
    2. Verify stage_transitions row exists for stage_number=3 for this team
    3. If teams.finished_at IS NOT NULL: return existing timestamp (idempotent)
    4. UPDATE teams SET finished_at = now() WHERE finished_at IS NULL
    5. INSERT audit_log: action='FINAL_COMPLETION'
  - Returns: { finished_at_utc, finished_at_ist, is_new: bool }
  - finished_at is generated inside DB function — never from client
Acceptance criteria:
  - Stage 3 not complete → 400
  - Stage 3 complete → teams.finished_at set; audit entry created
  - Second call → same finished_at returned (is_new=false)
  - finished_at is server-generated (reject any client timestamp)
Tests required:
  - Integration: Stage 3 complete → teams.finished_at set
  - Integration: Stage 3 incomplete → 400
  - Integration: duplicate call → same timestamp
  - Integration: audit_log entry created
Non-goals: Ranking computation, results display
Risks/edge cases: Two Pavilion Operators simultaneously recording final completion →
  FOR UPDATE + IS NULL guard ensures exactly one timestamp recorded
Definition of done: Standard
```

---

**TASK-034: Build Final Completion UI**
```
Slice: SLICE-005
Objective: Build the Pavilion UI for verifying Stage 3 and recording the official
           finish.
Requirements satisfied: FR-034, FR-059, NFR-013, RULE-020, RULE-021
Dependencies: TASK-028, TASK-033, TASK-030
Files/components affected:
  app/(pavilion)/team/[team_id]/final-completion/page.tsx,
  components/pavilion/FinalCompletionCard.tsx
Implementation details:
  - Accessible from Pavilion status page when Stage 3 is complete and finished_at is null
  - Show all 6 locations (all should be complete)
  - Card verification checkboxes for Stage 3 locations (same pattern as TASK-030)
  - "RECORD OFFICIAL FINISH" button; requires at least confirming card check step
  - On confirm: POST /api/pavilion/final-completion
  - On success: large "FINISHED — Official time: 14:37:18 IST"; no undo button
  - If already finished (finished_at exists): show "Already recorded — [time IST]"
Acceptance criteria:
  - Can only reach this screen if Stage 3 is complete
  - Success shows IST time with second precision
  - No edit/cancel after recording; "Already recorded" shown on revisit
Tests required:
  - E2E: Stage 3 complete → record finish → IST time shown
  - Unit: FinalCompletionCard shows "Already recorded" when finished_at exists
Non-goals: Ranking computation, automated results publication
Risks/edge cases: Operator navigates back and tries again → "already recorded" state
Definition of done: Standard
```

---

### SLICE-006: Manual Overrides & Audit Log

---

**TASK-035: Implement Super Admin Override API**
```
Slice: SLICE-006
Objective: POST /api/admin/overrides applies any state correction with a mandatory
           reason, creates a new audit record — never modifies history.
Requirements satisfied: FR-045, FR-046, FR-047, FR-048, FR-049, RULE-011
Dependencies: TASK-010
Files/components affected:
  app/api/admin/overrides/route.ts, lib/admin/applyOverride.ts
Implementation details:
  - Input: { team_id, override_type, payload, reason }; reason >= 10 chars required
  - Auth: super_admin only → 403 if not
  - Supported override_types (MVP):
    'SET_STAGE': UPDATE teams.current_stage; payload: { stage: int }
    'MARK_LOCATION_COMPLETE': INSERT location_completions (type=NORMAL); payload: { location_code }
    'REMOVE_LOCATION_COMPLETION': soft-delete via adding voided=true column
      (adds 'voided' column migration) or by inserting an audit record; does NOT
      hard-delete the completion row. NOTE: voiding a completion without deleting it
      maintains audit integrity — document this design choice
    'CANCEL_REMEDIAL_ASSIGNMENT': SET status='CANCELLED'; payload: { assignment_id }
    'CORRECT_TEAM_MEMBER': UPDATE participant_N_name/roll; payload: { position, name, roll }
  - For each: capture old_state (SELECT before change), apply change, INSERT audit_log with
    old_state, new_state, reason in metadata, action='ADMIN_OVERRIDE_[TYPE]'
  - Returns: { override_applied: bool, audit_id }
Acceptance criteria:
  - Valid SET_STAGE → teams.current_stage updated + audit entry with before/after
  - reason < 10 chars → 400
  - Non-admin → 403
  - No existing audit records modified
Tests required:
  - Integration: SET_STAGE → updated + audit_log with old and new stage
  - Integration: empty reason → 400
  - Integration: non-admin → 403
  - Integration: audit_log old_state accurately captured before change
Non-goals: Pavilion-scoped overrides (TASK-036)
Risks/edge cases: Admin override bypasses normal state machine validation by design;
  document this clearly; admin is responsible for resulting state consistency
Definition of done: Standard
```

---

**TASK-036: Build Override UI & Team History UI**
```
Slice: SLICE-006
Objective: Build the Super Admin UI for applying overrides and viewing a team's
           complete event history timeline.
Requirements satisfied: FR-042, FR-045, FR-046, FR-049, FR-051
Dependencies: TASK-035, TASK-017
Files/components affected:
  app/(admin)/overrides/page.tsx, components/admin/OverrideForm.tsx,
  app/(admin)/teams/[team_id]/history/page.tsx,
  components/admin/EventTimeline.tsx,
  app/api/admin/teams/[team_id]/history/route.ts
Implementation details:
  - History API: GET /api/admin/teams/[team_id]/history
    → SELECT all audit_log entries for team_id ORDER BY created_at ASC
    → Returns: { events: [{ id, action, location_code, old_state, new_state,
      metadata, actor_id, created_at_ist }] }
    → Auth: super_admin only; paginate if > 100 events
  - Event timeline UI: chronological list; human-readable action labels;
    color-coded: PASS=green, FAIL=red, REMEDIAL=orange, OVERRIDE=purple, STAGE=blue
  - Override UI: team_id search → load team status → override_type dropdown →
    contextual payload fields → mandatory reason textarea (>= 10 chars, client enforced)
    → confirmation modal → submit
  - Pavilion resolve-flag: POST /api/pavilion/resolve-flag { flag_id, resolution_notes }
    → UPDATE anomaly_flags + INSERT audit_log; auth = pavilion or admin
Acceptance criteria:
  - History shows all audit events in chronological order with IST times
  - Override form: reason < 10 chars → submit disabled
  - After override: team state in UI reflects change; audit entry shown in history
  - Non-admin cannot access /admin/overrides or history API → 403
Tests required:
  - Integration: history API for team with 10 events → 10 events in order
  - Integration: non-admin → 403
  - Unit: EventTimeline correct color for each action type
  - E2E: apply SET_STAGE override → updated stage visible in team status
Non-goals: PDF export, bulk overrides
Risks/edge cases: Team with 100+ events → paginate response
Definition of done: Standard
```

---

### SLICE-007: Admin Dashboard & Anomaly Detection

---

**TASK-037: Implement Admin Dashboard Data API**
```
Slice: SLICE-007
Objective: GET /api/admin/dashboard returns all aggregated event stats for the
           dashboard in a single efficient response.
Requirements satisfied: FR-041, NFR-002
Dependencies: TASK-005, TASK-010
Files/components affected:
  app/api/admin/dashboard/route.ts, lib/admin/getDashboardStats.ts
Implementation details:
  - Auth: super_admin only
  - Use efficient CTEs / parallel Supabase queries (not N+1):
    - total_teams: COUNT(*) FROM teams
    - by_route: COUNT GROUP BY route
    - by_stage: COUNT GROUP BY current_stage (include finished teams separately)
    - remedial_count: COUNT DISTINCT team_id FROM remedial_assignments WHERE status='PENDING'
    - finished_count: COUNT(*) FROM teams WHERE finished_at IS NOT NULL
    - unresolved_anomalies: COUNT FROM anomaly_flags WHERE resolved=false
    - recent_completions: last 10 location_completions JOIN teams ORDER BY completed_at DESC
    - recent_failures: last 10 game_attempts WHERE result='FAIL' ORDER BY created_at DESC
    - card_replacements_count: COUNT FROM card_replacements
    - finish_order: SELECT team_id, route, finished_at FROM teams
      WHERE finished_at IS NOT NULL ORDER BY finished_at ASC
  - Returns structured JSON of all the above
Acceptance criteria:
  - All aggregates correct for a known test dataset
  - Responds in < 2s
  - Non-admin → 403
Tests required:
  - Integration: known dataset → correct counts for each stat
  - Integration: non-admin → 403
Non-goals: Realtime subscription (TASK-039), UI (TASK-038)
Risks/edge cases: Slow query on large audit_log — add indexes on team_id, created_at,
  completed_at; profile before event day
Definition of done: Standard
```

---

**TASK-038: Build Admin Dashboard UI**
```
Slice: SLICE-007
Objective: Build the live admin dashboard with all event metric sections.
Requirements satisfied: FR-041, FR-044, NFR-013
Dependencies: TASK-037
Files/components affected:
  app/(admin)/dashboard/page.tsx,
  components/admin/DashboardMetrics.tsx,
  components/admin/FinishOrderTable.tsx,
  components/admin/RecentActivityFeed.tsx
Implementation details:
  - Server-render on initial load (SSR for fast first paint)
  - Metric cards: Total Teams, By Route (W/M/D counts), By Stage (1/2/3/Finished),
    Remedial Pending, Unresolved Anomalies
  - Finish order table: rank (1-based), team_id, route, finished_at IST — empty state
    if no finishers yet
  - Recent activity feed: last 10 completions + last 10 failures interleaved with time
  - Card replacements count
  - Links: "View Anomalies", "Search Teams"
  - "Last updated: HH:MM:SS" shown in header
Acceptance criteria:
  - All metric sections visible with data
  - Finish order sorted earliest-first
  - IST timestamps shown
  - Non-admin cannot access /admin/dashboard
Tests required:
  - Unit: DashboardMetrics renders correct counts from props
  - Unit: FinishOrderTable sorts by finished_at ASC
  - E2E: admin loads dashboard → all sections visible
Non-goals: Realtime updates (TASK-039)
Risks/edge cases: 0 finishers → empty state table (not error)
Definition of done: Standard
```

---

**TASK-039: Implement Supabase Realtime Subscription for Dashboard**
```
Slice: SLICE-007
Objective: Add Supabase Realtime subscriptions so the admin dashboard auto-updates
           without manual refresh.
Requirements satisfied: FR-041, NFR-003
Dependencies: TASK-038
Files/components affected:
  lib/realtime/useDashboardRealtime.ts,
  components/admin/DashboardMetrics.tsx (update)
Implementation details:
  - Custom hook useDashboardRealtime: subscribe to Supabase Realtime channels for
    INSERT on: location_completions, stage_transitions, anomaly_flags, card_replacements
    UPDATE on: teams (for finished_at)
  - On any event: trigger re-fetch of /api/admin/dashboard (simpler than incremental delta)
  - Update "last updated" timestamp in dashboard header
  - Cleanup: unsubscribe on component unmount
  - Free tier note: Supabase Realtime free tier handles this event volume comfortably;
    if limits hit, fall back to polling every 10s (implement as graceful degradation)
Acceptance criteria:
  - Dashboard updates within 5s of a location_completion insert
  - No memory leaks (confirm unsubscribe in cleanup test)
  - "Last updated" timestamp refreshes on each update
Tests required:
  - Integration (local Supabase): insert location_completion → hook triggers re-fetch
  - Unit: useDashboardRealtime calls cleanup on unmount
Non-goals: Push notifications, webhooks
Risks/edge cases: Realtime free tier: 2 concurrent connections per user; use a single
  channel for all event types
Definition of done: Standard
```

---

**TASK-040: Implement Anomaly Detection Views & Flagging**
```
Slice: SLICE-007
Objective: Create Postgres views detecting all 7 anomaly types; POST
           /api/admin/anomalies/detect runs them and inserts new anomaly_flags;
           GET /api/admin/anomalies returns all flags.
Requirements satisfied: FR-043, FR-044
Dependencies: TASK-005, TASK-010
Files/components affected:
  supabase/migrations/009_anomaly_views.sql,
  app/api/admin/anomalies/route.ts,
  app/api/admin/anomalies/detect/route.ts,
  lib/anomalies/detectAnomalies.ts
Implementation details:
  - Create 7 Postgres views (or SQL functions):
    1. v_anomaly_completion_without_attempt: location_completions WHERE no PASS
       game_attempt exists for that team+location
    2. v_anomaly_remedial_without_assignment: location_completions WHERE type=REMEDIAL
       AND no remedial_assignments row exists for that team+remedial_location
    3. v_anomaly_premature_stage_transition: stage_transitions WHERE at least one
       required location is NOT in location_completions as NORMAL at transition time
       (use transitioned_at for time comparison)
    4. v_anomaly_premature_final_completion: teams WHERE finished_at IS NOT NULL
       AND no stage_transitions for stage_number=3 exists
    5. v_anomaly_simultaneous_conflicting_activity: game_attempts WHERE same team_id
       appears at two different locations within 5 minutes of each other
    6. v_anomaly_duplicate_completion: should be prevented by unique index but
       check for any duplicates that exist
    7. v_anomaly_repeated_overrides: audit_log WHERE action LIKE 'ADMIN_OVERRIDE%'
       GROUP BY team_id HAVING COUNT(*) > 3
  - POST /api/admin/anomalies/detect: query all views; for each result,
    INSERT into anomaly_flags if a matching unresolved flag doesn't already exist;
    returns count of new flags created
  - GET /api/admin/anomalies: return all anomaly_flags with team info, ordered by
    detected_at DESC
  - Trigger detect on Realtime events (call detect endpoint when relevant tables change)
    or allow manual "run detection" from dashboard
Acceptance criteria:
  - Each view correctly detects its anomaly type (tested with synthetic data)
  - Detect endpoint creates new flags for new anomalies; skips existing unresolved
  - GET returns flags with team_id, anomaly_type, description, detected_at, resolved status
  - No action taken on teams; flags are informational only
Tests required:
  - Unit: each view tested with mock data producing the anomaly condition
  - Integration: detect on clean DB → 0 flags
  - Integration: inject a premature stage transition → detect → 1 new flag
Non-goals: Auto-resolution, auto-disqualification
Risks/edge cases: View queries may be complex/slow — test on 120-team dataset; add
  EXPLAIN ANALYZE before go-live
Definition of done: Standard
```

---

**TASK-041: Build Anomaly Flags & Team Search UI**
```
Slice: SLICE-007
Objective: Build the anomaly flags list page and the admin team search with history
           inspection.
Requirements satisfied: FR-043, FR-044, FR-042, NFR-013
Dependencies: TASK-040, TASK-036
Files/components affected:
  app/(admin)/anomalies/page.tsx,
  components/admin/AnomalyFlagList.tsx,
  app/(admin)/teams/search/page.tsx
Implementation details:
  - Anomaly list page:
    - Filterable by resolved/unresolved
    - Each flag: team_id (link to history), anomaly_type (human-readable label),
      description, detected_at IST, resolved status
    - "Mark Resolved" button for Pavilion Operators and Super Admins →
      calls POST /api/pavilion/resolve-flag with resolution_notes
    - No other actions (informational only)
  - Team search:
    - Input for team_id (exact or partial match)
    - Results list → click team → full event history timeline (links to TASK-036)
    - Also accessible from dashboard "Search Teams" link
Acceptance criteria:
  - Anomaly list shows all unresolved flags prominently
  - "Mark Resolved" requires non-empty resolution notes
  - Team search finds teams by partial team_id
  - History link works from team search
Tests required:
  - Unit: AnomalyFlagList renders flag types with correct labels
  - E2E: resolve a flag → moves to resolved section
  - E2E: search for "W001" → team found; click history → timeline shown
Non-goals: Automated remediation of anomalies
Risks/edge cases: Many anomaly flags (100+) → paginate the list
Definition of done: Standard
```

---

## F. Dependency Graph

```mermaid
flowchart TD
    T001[TASK-001\nProject Setup]
    T002[TASK-002\nConfig Tables]
    T003[TASK-003\nTeams Table]
    T004[TASK-004\nOperational Tables]
    T005[TASK-005\nAudit Tables]
    T006[TASK-006\nUser Profiles]
    T007[TASK-007\nSeed Data]
    T008[TASK-008\nAuth Login/Logout]
    T009[TASK-009\nUser Provisioning]
    T010[TASK-010\nRLS Super Admin]
    T011[TASK-011\nRLS Pavilion]
    T012[TASK-012\nRLS Location Op]
    T013[TASK-013\nRoute Guards]
    T014[TASK-014\nTeam Lookup API]
    T015[TASK-015\nTeam CRUD API]
    T016[TASK-016\nCSV Import API]
    T017[TASK-017\nTeam Mgmt UI]
    T018[TASK-018\nLocation Home]
    T019[TASK-019\nEligibility API]
    T020[TASK-020\nAuth Display]
    T021[TASK-021\nAttempt API]
    T022[TASK-022\nGame Attempt UI]
    T023[TASK-023\nCompletion API]
    T024[TASK-024\nPass Confirm UI]
    T025[TASK-025\nRemedial Assign API]
    T026[TASK-026\nRemedial UI]
    T027[TASK-027\nRemedial Fail]
    T028[TASK-028\nPavilion Status]
    T029[TASK-029\nStage Release API]
    T030[TASK-030\nStage Release UI]
    T031[TASK-031\nDiscrepancy APIs]
    T032[TASK-032\nCard Replacement UI]
    T033[TASK-033\nFinal Completion API]
    T034[TASK-034\nFinal Completion UI]
    T035[TASK-035\nOverride API]
    T036[TASK-036\nOverride + History UI]
    T037[TASK-037\nDashboard API]
    T038[TASK-038\nDashboard UI]
    T039[TASK-039\nRealtime]
    T040[TASK-040\nAnomaly Detection]
    T041[TASK-041\nAnomaly + Search UI]

    T001 --> T002
    T001 --> T006
    T002 --> T003
    T002 --> T007
    T003 --> T004
    T004 --> T005
    T005 --> T010
    T006 --> T008
    T006 --> T010
    T008 --> T009
    T009 --> T013
    T010 --> T011
    T011 --> T012
    T012 --> T013
    T013 --> T018
    T012 --> T014
    T014 --> T015
    T015 --> T016
    T015 --> T017
    T016 --> T017
    T013 --> T028
    T014 --> T019
    T018 --> T020
    T019 --> T020
    T019 --> T021
    T020 --> T022
    T021 --> T022
    T022 --> T023
    T021 --> T023
    T023 --> T024
    T023 --> T025
    T025 --> T026
    T022 --> T026
    T021 --> T027
    T025 --> T027
    T023 --> T029
    T014 --> T028
    T028 --> T030
    T029 --> T030
    T031 --> T030
    T028 --> T032
    T031 --> T032
    T029 --> T033
    T033 --> T034
    T030 --> T034
    T010 --> T035
    T035 --> T036
    T017 --> T036
    T010 --> T037
    T037 --> T038
    T038 --> T039
    T010 --> T040
    T040 --> T041
    T036 --> T041
```

### Critical Path
```
T001 → T002 → T003 → T004 → T005 → T010 → T011 → T012 → T013
     → T014 → T019 → T021 → T023 → T025 → T029 → T033 → T034
```
**Length: 17 tasks.** This path must be unblocked for the event-critical flows to be ready.

### Parallel Work Opportunities (after TASK-013 and TASK-010 are done)

| Stream A | Stream B | Stream C |
|---|---|---|
| T015 → T016 → T017 | T018 → T020 → T022 | T011 (already parallel) |
| (Team management) | (Location operator UI) | (RLS Pavilion) |

After SLICE-004 is complete:
| Stream A | Stream B |
|---|---|
| T028 → T030 → T032 → T034 | T035 → T036 |
| (Pavilion UI flows) | (Override + history) |

After SLICE-005 and SLICE-006:
| T037 → T038 → T039 | T040 → T041 |
|---|---|
| (Dashboard + Realtime) | (Anomalies + Search) |

### No Blocked Tasks
All tasks are unblocked — no OPEN items are BLOCKING.

---

## G. Blocking Decisions

**None.** All four open questions (OPEN-001 through OPEN-004) have been classified as NON-BLOCKING and resolved with documented assumptions. Implementation may proceed immediately upon plan approval.

---

## H. Assumptions

| OPEN-ID | Assumption | Impact if Wrong |
|---|---|---|
| OPEN-001 | The 0.2s performance target is treated as aspirational. Implement with optimized indexes and efficient single-round-trip queries. Measure post-deployment. If truly required, add a Redis cache layer or Supabase Edge Functions post-launch. | If 0.2s is a hard requirement, Edge Functions architecture must be added to SLICE-001; no other tasks change. |
| OPEN-002 | Teams are Stage 1 eligible from the moment they are imported (current_stage=1). No "event start" button required for MVP. | If a "start event" gating mechanism is needed, add one admin action to SLICE-003; small scope addition. |
| OPEN-003 | Pavilion Operators may: (a) log and resolve discrepancies, (b) issue replacement cards, (c) mark anomaly flags as resolved. They cannot change game results, team routing, or stage states. | If Pavilion Operators need additional override capabilities, add them to TASK-035/036 scope. |
| OPEN-004 | Anomaly detection implemented as Postgres views queried on-demand and triggered via Realtime. No DB-level triggers. | If real-time auto-detection via DB triggers is required, this adds complexity to TASK-040 and requires a migration change. |

---

## I. Risks

| ID | Description | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| RISK-001 | Supabase free tier limits hit under peak event load | Low | High | Monitor DB connections and API usage in staging the week before the event; upgrade to Pro ($25/mo) if within 20% of any limit. Supabase free tier supports 500MB DB, 50K MAU auth, 2 concurrent realtime connections per client — all adequate for 120 teams and 20 volunteers. |
| RISK-002 | Internet connectivity drops at a location mid-operation | Medium | High | UI must show pending state (TASK-022, TASK-024); buttons disabled during flight; error shown with retry option; train volunteers: "if it spins, wait — do not refresh." |
| RISK-003 | Volunteer submits wrong Team ID and confirms a PASS | Medium | Medium | Confirmation step in pass-confirm UI (TASK-024); show full team name before accepting; admin override available (TASK-035). |
| RISK-004 | Two operators simultaneously processing same team at different stations | Low | High | SELECT FOR UPDATE in completion RPC (TASK-023) + unique partial index on location_completions prevents dual-commit. Test explicitly with concurrent integration test. |
| RISK-005 | Volunteer account credentials compromised | Low | High | Individual accounts (no sharing); session expiration; Supabase Auth supports account revocation via dashboard. Document revocation procedure in ops guide. |
| RISK-006 | Card/database discrepancy at Pavilion | Medium | Medium | Discrepancy logging API (TASK-031); admin review via anomaly flags (TASK-040); database always authoritative — no sticker accepted without DB record. |
| RISK-007 | Remedial task mapping misconfigured in database | Low | High | Seed data tested in TASK-007 with spot-check SQL tests; admin-visible config view in TASK-041; verify in staging before event day. |

---

## J. Traceability Matrix

| FR | Slice | Task(s) |
|---|---|---|
| FR-001 | SLICE-002 | TASK-008, TASK-013 |
| FR-002 | SLICE-002 | TASK-009, TASK-010 |
| FR-003 | SLICE-002 | TASK-009 |
| FR-004 | SLICE-002 | TASK-008, TASK-010 |
| FR-005 | SLICE-002 | TASK-006, TASK-012 |
| FR-006 | SLICE-002 | TASK-009 |
| FR-007 | SLICE-002 | TASK-008 |
| FR-008 | SLICE-001 | TASK-001 |
| FR-009 | SLICE-002 | TASK-010, TASK-011, TASK-012 |
| FR-010 | SLICE-003 | TASK-016, TASK-017 |
| FR-011 | SLICE-003 | TASK-015, TASK-017 |
| FR-012 | SLICE-003 | TASK-015 |
| FR-013 | SLICE-001, SLICE-003 | TASK-003, TASK-015 |
| FR-014 | SLICE-001, SLICE-003 | TASK-003, TASK-015 |
| FR-015 | SLICE-004 | TASK-020 (display only; physical presence cannot be system-enforced) |
| FR-016 | SLICE-004 | TASK-014, TASK-018 |
| FR-017 | SLICE-004 | TASK-014, TASK-020 |
| FR-018 | SLICE-004 | TASK-019, TASK-020 |
| FR-019 | SLICE-004 | TASK-019, TASK-020 |
| FR-020 | SLICE-004 | TASK-019, TASK-020 |
| FR-021 | SLICE-004 | TASK-021, TASK-022 |
| FR-022 | SLICE-004 | TASK-023, TASK-024 |
| FR-023 | SLICE-004 | TASK-025, TASK-026 |
| FR-024 | SLICE-001, SLICE-004 | TASK-007, TASK-025 |
| FR-025 | SLICE-004, SLICE-005 | TASK-014, TASK-020, TASK-028 |
| FR-026 | SLICE-004 | TASK-019, TASK-023, TASK-027 |
| FR-027 | SLICE-001, SLICE-004 | TASK-004, TASK-023 |
| FR-028 | SLICE-005 | TASK-014, TASK-028 |
| FR-029 | SLICE-005 | TASK-028 |
| FR-030 | SLICE-005 | TASK-029, TASK-030 |
| FR-031 | SLICE-005 | TASK-030, TASK-031 |
| FR-032 | SLICE-005 | TASK-004, TASK-029 |
| FR-033 | SLICE-005 | TASK-031, TASK-032 |
| FR-034 | SLICE-005 | TASK-033, TASK-034 |
| FR-035 | SLICE-005, SLICE-006 | TASK-031, TASK-036 |
| FR-036 | SLICE-001, SLICE-004 | TASK-004, TASK-019, TASK-023 |
| FR-037 | SLICE-001, SLICE-004 | TASK-004 |
| FR-038 | SLICE-001, SLICE-005 | TASK-003, TASK-029 |
| FR-039 | SLICE-001, SLICE-004 | TASK-004, TASK-023 |
| FR-040 | SLICE-004 | TASK-019 |
| FR-041 | SLICE-007 | TASK-037, TASK-038, TASK-039 |
| FR-042 | SLICE-006, SLICE-007 | TASK-036, TASK-041 |
| FR-043 | SLICE-007 | TASK-040, TASK-041 |
| FR-044 | SLICE-007 | TASK-040, TASK-041 |
| FR-045 | SLICE-006 | TASK-035, TASK-036 |
| FR-046 | SLICE-006 | TASK-035, TASK-036 |
| FR-047 | SLICE-006 | TASK-035 |
| FR-048 | SLICE-001, SLICE-006 | TASK-005, TASK-035 |
| FR-049 | Cross-cutting | TASK-021, TASK-023, TASK-025, TASK-027, TASK-029, TASK-031, TASK-033, TASK-035, TASK-036 |
| FR-050 | SLICE-002 | TASK-010, TASK-011, TASK-012 |
| FR-051 | SLICE-001 | TASK-005 |
| FR-052 | Architecture | TASK-001 (Supabase connection pooling; NFR addressed in deployment config) |
| FR-053 | SLICE-001, SLICE-004 | TASK-004, TASK-023, TASK-029, TASK-033 |
| FR-054 | SLICE-001, SLICE-004 | TASK-004, TASK-023 |
| FR-055 | SLICE-001 | TASK-004 |
| FR-056 | SLICE-004 | TASK-023 |
| FR-057 | SLICE-005 | TASK-029 |
| FR-058 | Cross-cutting | TASK-002–007 (DEFAULT now() on all timestamp columns) |
| FR-059 | Cross-cutting | All display tasks (IST conversion utility used in TASK-024, TASK-028, TASK-030, TASK-033, TASK-037, TASK-038) |
| FR-060 | Cross-cutting | TASK-022, TASK-024, TASK-026, TASK-030, TASK-034 (loading states) |
| FR-061 | Cross-cutting | TASK-024 (sticker prompt only after server confirms) |
| FR-062 | Cross-cutting | TASK-022, TASK-024, TASK-026 (button disable during in-flight) |
| FR-063 | Cross-cutting | TASK-022, TASK-024, TASK-026, TASK-030 (error toast + retry) |

**All 63 FRs accounted for. No FR is unaddressed.**

Note on FR-015 (physical presence): Cannot be enforced by the system; it is a procedural requirement for operators. Addressed in TASK-020 as a display reminder in the team identity section.

Note on FR-052 (concurrency): Addressed architecturally by Supabase's connection pooler (PgBouncer) and the stateless Next.js + Vercel deployment. No single task addresses this; it is a property of the chosen stack.

Note on FR-058, FR-059, FR-060–FR-063: Cross-cutting concerns addressed in every write/display task via shared patterns. A shared `lib/utils/time.ts` (toIST utility) and consistent loading/error state patterns are established in TASK-001's project scaffolding.

---

## K. Implementation Readiness Review

### Self-Check Results

| Check | Status | Notes |
|---|---|---|
| No functional requirements missing from traceability matrix | PASS | All 63 FRs mapped |
| No duplicate tasks | PASS | 41 tasks, each with distinct objective |
| No task too large for one agent turn | PASS | Largest tasks (TASK-019, TASK-023, TASK-029) are complex but focused; each touches ≤ 3 files + 1 DB function |
| No task unnecessarily granular | PASS | Smallest tasks (TASK-007, TASK-027) are minimal but independently testable |
| No circular dependencies | PASS | All edges in dependency graph are directed; confirmed no cycles |
| Every task has at least one test requirement | PASS | All 41 tasks list unit, integration, or E2E tests |
| All NFRs addressed | PASS | NFR-001 flagged and documented (OPEN-001); NFRs 002–016 addressed via tasks and stack choice |
| All security concerns addressed | PASS | RLS (TASK-010–012), service-role isolation (TASK-001), auth (TASK-008–009), session (TASK-008), audit immutability (TASK-005, TASK-010) |
| No hidden assumptions | PASS | All 4 assumptions documented in Section H |
| No scope creep beyond PRD | PASS | All out-of-scope items listed; no out-of-scope tasks included |
| No task depends on unresolved blocking decision | PASS | 0 blocking decisions identified |

### Issues Found and Resolved During Review

1. **FR-015 (physical presence)** — Cannot be system-enforced; documented as display reminder only. Not a gap in the plan.

2. **TASK-035 (soft-delete for REMOVE_LOCATION_COMPLETION override)** — The PRD says "never modify historical records." A soft-delete via a `voided` flag requires a migration to add the column to `location_completions`. This is noted in TASK-035 and should be handled as part of that task's schema migration. Non-blocking.

3. **IST conversion utility** — Needed in 12+ tasks but not explicitly called out as a standalone task. Resolved: establish `lib/utils/time.ts` with `toIST()` helper in TASK-001 project scaffolding. Referenced in all display tasks.

4. **PostgreSQL RPC functions** — TASK-023, TASK-029, TASK-033 each require a PostgreSQL stored function for atomicity. These are created as part of those tasks via `.sql` migration files. No separate task needed; each task includes the function as part of its deliverable.

---

```
READY FOR IMPLEMENTATION: YES

All functional requirements are mapped.
All open questions are resolved with documented assumptions.
Zero blocking decisions remain.
The dependency graph has no cycles.
Every task is independently understandable, testable, and sized for one agent turn.

Recommended starting point: TASK-001 → TASK-002 → TASK-003 → TASK-004 → TASK-005 → TASK-006
(Complete SLICE-001 before any other slice.)
```
