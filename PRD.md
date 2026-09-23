# Product Requirements Document

**Project**: Scotland Yard Round 1 — Operations Application
**Date**: 2026-09-23
**Status**: Draft

---

## 1. Overview

This document specifies the product requirements for the Scotland Yard Round 1 Operations Application — a secure, staff-only, role-based web application for managing team progress during Round 1 of the Scotland Yard campus event at NITK Surathkal.

The application is the **authoritative source of record** for all team progress. It is not a scoreboard or a digital replica of the physical card. It is an event state machine and operational control system that removes rule interpretation from volunteers, enforces game rules at the database layer, and maintains an immutable audit trail of all actions.

Participants do not have access. The application is exclusively for authorized event staff.

---

## 2. Goals and Success Metrics

- All team progress changes are recorded, timestamped by the server, and auditable.
- Volunteers at any station can process a team arrival in under 60 seconds without needing to know routing rules.
- Zero data integrity violations occur during the live event (duplicate completions, unauthorized progressions, incorrect remedial assignments).
- 20+ simultaneous users are supported without operational degradation.
- Sticker swaps and lost cards do not affect the authoritative result; the database is always the final answer.
- Official finish times are recorded with second-level precision using server-generated IST timestamps.
- The final standings tie-breaker (fastest cumulative time from event start to official finish) is calculable directly from server timestamps.

---

## 3. Background and Context

The Scotland Yard campus event at NITK Surathkal sends approximately 120 teams of three participants across six game locations in a structured route-and-stage format. Historically, progress was tracked manually through physical team cards and stickers.

Manual tracking created compounding problems: sticker swaps between teams were difficult to detect, lost cards erased progress records, remedial assignments depended on volunteer memory, and concurrent activity at multiple stations had no reliable coordination.

This application replaces manual coordination with a controlled, database-backed system. The physical team card is retained as a participant-facing element of the game experience, but all official decisions — eligibility, completion, remedial assignment, stage release, and final ranking — are made from the database, not the card.

---

## 4. Stakeholders

| Role              | Description                        | Interest                                                                     |
| ----------------- | ---------------------------------- | ---------------------------------------------------------------------------- |
| Event Organiser   | NITK Scotland Yard organizing team | Overall event outcome, fair results, smooth operations                       |
| Super Admin       | Technical/senior organiser staff   | Full system control, override capability, final results                      |
| Pavilion Operator | Senior volunteers at Pavilion      | Stage verification, next-stage release, card replacement, exception handling |
| Location Operator | Volunteers at each game station    | Team lookup, eligibility check, attempt recording, remedial assignment       |
| Participants      | ~360 students in ~120 teams        | Not system users; affected by the accuracy of the system                     |

---

## 5. Event Model Reference

### Routes, Stages, and Locations

| Route | Stage 1 | Stage 2 | Stage 3 |
| ----- | ------- | ------- | ------- |
| White | A1 + A2 | B1 + B2 | C1 + C2 |
| Milk  | B1 + B2 | C1 + C2 | A1 + A2 |
| Dark  | C1 + C2 | A1 + A2 | B1 + B2 |

### Location Reference

| Code | Location                        |
| ---- | ------------------------------- |
| A1   | STEP                            |
| A2   | Student Activity Centre (SAC)   |
| B1   | LHC-D                           |
| B2   | New Sports Complex              |
| C1   | CSE Department                  |
| C2   | Silver Jubilee Auditorium (SJA) |

All teams start at LHC-C. Stage 1 clues are distributed physically at the event start. The application initializes all teams to Stage 1 eligible; no Pavilion action is required to begin Stage 1. Pavilion handles Stage 2 and Stage 3 transitions only.

### Remedial Task Mapping

Remedial tasks follow a positional rule: failing at position _N_ of Stage _K_ assigns the location at position _N_ of Stage _K-1_ (on the same route). Stage 1 failures have no remedial task.

**White Route:**

| Failed Location (Stage) | Remedial Location |
| ----------------------- | ----------------- |
| B1 (Stage 2, pos 1)     | A1                |
| B2 (Stage 2, pos 2)     | A2                |
| C1 (Stage 3, pos 1)     | B1                |
| C2 (Stage 3, pos 2)     | B2                |

**Milk Route:**

| Failed Location (Stage) | Remedial Location |
| ----------------------- | ----------------- |
| C1 (Stage 2, pos 1)     | B1                |
| C2 (Stage 2, pos 2)     | B2                |
| A1 (Stage 3, pos 1)     | C1                |
| A2 (Stage 3, pos 2)     | C2                |

**Dark Route:**

| Failed Location (Stage) | Remedial Location |
| ----------------------- | ----------------- |
| A1 (Stage 2, pos 1)     | C1                |
| A2 (Stage 2, pos 2)     | C2                |
| B1 (Stage 3, pos 1)     | A1                |
| B2 (Stage 3, pos 2)     | A2                |

This mapping shall be stored in the database (not hardcoded in application logic).

---

## 6. User Stories

### Location Operator

- As a Location Operator, I want to enter a Team ID and immediately see whether the team is authorized to play at my station, so I never have to know or remember routing rules.
- As a Location Operator, I want to see the registered participant names (and roll numbers if available) after entering the Team ID, so I can verify identity against physical IDs.
- As a Location Operator, I want to record each game attempt (pass or fail) as it happens, so the system maintains an accurate attempt history.
- As a Location Operator, I want the system to display the remedial task automatically after three failed attempts, so I never have to invent or remember the assignment.
- As a Location Operator, I want to be prompted to issue the physical sticker only after the system confirms the database write, so I never hand out a sticker before the record is saved.

### Pavilion Operator

- As a Pavilion Operator, I want to see a team's complete digital progress upon entering their Team ID, so I can verify stage completion quickly.
- As a Pavilion Operator, I want to compare each location's digital status against the stickers on the physical card, so I can detect sticker swaps.
- As a Pavilion Operator, I want to release the next stage with a single confirmed action, so the team can continue without delays.
- As a Pavilion Operator, I want to issue a replacement card backed by the database record, so a lost physical card does not erase legitimate progress.
- As a Pavilion Operator, I want to record the official finish of a team after Stage 3 verification, so the server-generated timestamp is accurate for ranking.
- As a Pavilion Operator, I want to log and resolve card/database discrepancies with a mandatory reason, so exceptions are handled with a full audit trail.

### Super Admin

- As a Super Admin, I want to import the full team list via CSV and also add or modify individual teams, so I can manage registrations efficiently.
- As a Super Admin, I want to view all teams, their current states, and their complete event histories in a live dashboard, so I can monitor the event in real time.
- As a Super Admin, I want to perform state overrides with a mandatory reason field, so legitimate corrections never compromise the integrity of the audit log.
- As a Super Admin, I want to see flagged anomalies in the admin dashboard, so I am proactively alerted to data integrity concerns without waiting for volunteers to report them.
- As a Super Admin, I want to access the final completion order with official timestamps, so I can determine results without dispute.

---

## 7. Functional Requirements

### 7.1 Authentication and User Management

- **FR-01**: The system shall require all users to authenticate before accessing any feature.
- **FR-02**: The system shall support exactly three roles: Super Admin, Pavilion Operator, and Location Operator.
- **FR-03**: Account creation shall be restricted to Super Admins. There shall be no public registration.
- **FR-04**: Participant accounts and anonymous operational access shall not be permitted.
- **FR-05**: Each Location Operator account shall be assigned to exactly one station. Operators may only interact with their assigned station.
- **FR-06**: Each volunteer shall have an individual personal account. Shared station accounts shall not be used.
- **FR-07**: The system shall support secure logout and appropriate session expiration.
- **FR-08**: Service-role database credentials shall never be exposed to the browser. All privileged operations shall be mediated by the backend.
- **FR-09**: Authorization shall be enforced at the database layer (Row Level Security). Frontend-only guards are insufficient.

### 7.2 Team Management

- **FR-10**: The system shall allow Super Admins to import teams in bulk via CSV upload.
- **FR-11**: The system shall allow Super Admins to add individual teams and modify team member details through the admin UI.
- **FR-12**: Each team shall have a unique Team ID (route prefix W/M/D followed by a number, e.g., W001, M014, D027).
- **FR-13**: Each team shall be assigned to exactly one route (White, Milk, or Dark). The route shall be stored explicitly in the database in addition to being derivable from the Team ID prefix.
- **FR-14**: Each team shall have exactly three registered participants. Each participant record shall include a name (required) and a roll number (optional; displayed to operators when present).
- **FR-15**: A team cannot continue with fewer than three members physically present. The operator is responsible for verifying physical presence.

### 7.3 Location Operations

- **FR-16**: A Location Operator shall enter a Team ID to retrieve the team's identity and current status.
- **FR-17**: The system shall display registered participant names and roll numbers (when available) for identity verification.
- **FR-18**: The system shall determine and clearly display whether the team is authorized to play at the current location. The determination shall check:
  - the team's route includes this location in the current stage;
  - the previous stage is fully complete (both locations);
  - the location has not already been completed by this team;
  - there is no condition that blocks play (duplicate completion).
- **FR-19**: If the team is not authorized, the operator shall see a clear machine-readable reason (e.g., `NOT AUTHORIZED — Previous-stage requirements not satisfied`). The participant-facing message shall only be `Wrong Location` with no further routing information revealed.
- **FR-20**: A pending remedial task shall be displayed prominently but shall **not** block the team from playing at other eligible locations in the same stage. Remedial status is tracked per location, not as a global team block.
- **FR-21**: The system shall allow recording of up to 3 game attempts per visit (each attempt recorded with: team_id, location, attempt_number, result, operator_id, server_timestamp).
- **FR-22**: On a **PASS**, the system shall:
  1. Record the completion atomically.
  2. Generate and store a server-side timestamp.
  3. Confirm the write to the operator.
  4. Prompt the operator to issue the physical sticker.
     The sticker prompt shall only appear after the database write is confirmed.
- **FR-23**: On exhausting all 3 attempts (**FAIL**):
  - **Stage 1 location**: No remedial task is assigned. The system records the failure. The team's location status remains NOT_COMPLETED. The team may re-queue at the same location (fresh 3-attempt window) or attempt the other Stage 1 location. No restriction is imposed.
  - **Stage 2 or 3 location**: The system shall automatically assign the remedial task per the mapping table (Section 5). The operator is shown the assigned remedial location. The team's status for the failed location is set to REMEDIAL_REQUIRED.
- **FR-24**: Remedial task assignment shall use the database-stored mapping table (Section 5). Volunteers shall never determine the assignment manually.
- **FR-25**: The pending remedial task shall be visible on the team record wherever the team is searched across the system.
- **FR-26**: When a team plays their **assigned remedial location**, up to 3 attempts are allowed.
  - On PASS: remedial completion is recorded. The original failed location remains NOT_COMPLETED; the team must still pass it separately.
  - On FAIL (all 3 attempts): no nested remedial is assigned. The team goes back to queue. The remedial assignment remains open for a future retry.
- **FR-27**: Completing a remedial task does not complete the original failed location. These are independent records.

### 7.4 Pavilion Operations

- **FR-28**: A Pavilion Operator shall enter a Team ID to retrieve the team's complete digital progress (all location statuses, current stage, any pending remedial tasks).
- **FR-29**: The Pavilion interface shall display each location's completion status, remedial status, and stage progression state clearly.
- **FR-30**: The system shall verify that both locations in the current stage are COMPLETE before allowing stage release. Stage release shall be blocked if any required location is incomplete.
- **FR-31**: The Pavilion operator shall compare the physical card's stickers against the digital record:
  - Database complete + sticker present → proceed normally.
  - Database complete + sticker missing → database takes precedence; the discrepancy shall be logged.
  - Sticker present + database incomplete → sticker is not accepted; the operator shall escalate (the system records the discrepancy and flags it for admin review).
- **FR-32**: Stage release shall be an atomic operation recording: stage number, team_id, operator_id, and server-generated timestamp. It shall be idempotent — two operators cannot release the same stage for the same team twice.
- **FR-33**: Lost card: A Pavilion Operator may issue a replacement card. The system shall record: team_id, reason (required), replacement_number (sequential per team), issued_by, and server timestamp. The database remains authoritative.
- **FR-34**: After Stage 3 verification, the official finish shall be recorded atomically with a server-generated timestamp at second-level precision in IST (stored as UTC internally). This timestamp is the primary ranking input.
- **FR-35**: Pavilion Operators may perform exception overrides scoped to their workflow (resolving card/database mismatches, card replacement, exception escalation). Every override shall require a mandatory reason and shall create a new audit record.

### 7.5 State Machine

- **FR-36**: Team progress at each location shall be modeled as controlled state transitions. Only valid transitions may occur.
- **FR-37**: Location-level states shall include (at minimum): `NOT_STARTED`, `AUTHORIZED`, `PLAYING`, `PASS`, `FAILED`, `REMEDIAL_REQUIRED`, `REMEDIAL_COMPLETED`, `COMPLETED`.
- **FR-38**: Team-level stage states shall include (at minimum): `STAGE_1_IN_PROGRESS`, `STAGE_1_COMPLETE`, `STAGE_2_IN_PROGRESS`, `STAGE_2_COMPLETE`, `STAGE_3_IN_PROGRESS`, `FINISHED`.
- **FR-39**: All state transitions shall be enforced at the backend/database layer. The frontend shall not be trusted to enforce transitions.
- **FR-40**: Remedial status is tracked at the location-completion level. A pending remedial task for one location does not block the team from playing other eligible locations in the same stage.

### 7.6 Admin Dashboard

- **FR-41**: The admin dashboard shall display, in real time or near-real time:
  - total number of teams;
  - teams broken down by route;
  - teams broken down by current stage;
  - teams currently in REMEDIAL_REQUIRED status;
  - recent completions and recent failures across all stations;
  - card replacements issued;
  - official finish order (final completion timestamps).
- **FR-42**: Any team's complete event history (all attempts, completions, remedials, stage transitions, overrides) shall be searchable and inspectable by Super Admins.
- **FR-43**: The admin dashboard shall include an anomaly flag list showing unusual states. Anomalies to detect include (at minimum):
  - completion record without a valid prior authorization;
  - remedial completion without a matching remedial assignment;
  - stage transition recorded before both stage locations are complete;
  - final completion before Stage 3 is complete;
  - simultaneous activity for the same team at conflicting locations;
  - duplicate completion attempts for the same team at the same location;
  - repeated administrative overrides on the same record.
- **FR-44**: An anomaly flag shall trigger an admin review notification in the dashboard. It shall not automatically disqualify a team.

### 7.7 Manual Overrides

- **FR-45**: Super Admins may perform any state override. Pavilion Operators may perform overrides within their scoped workflow (see FR-35).
- **FR-46**: Every override shall require the operator to provide a mandatory written reason before the action is committed.
- **FR-47**: Overrides shall create new audit records. Historical records shall never be silently modified or deleted.
- **FR-48**: The override record shall capture: actor_id, action_type, team_id, affected_location (if applicable), original_state, new_state, reason, and server_timestamp.

### 7.8 Audit Logging

- **FR-49**: Every meaningful state change shall produce an immutable audit log entry. Audited events include (at minimum): all game attempts, all completions (normal and remedial), all remedial assignments, all stage transitions, final completion, all card replacements, and all overrides.
- **FR-50**: The audit log shall be append-only from all ordinary volunteer interfaces. Ordinary volunteers shall not be able to modify or delete audit records.
- **FR-51**: Audit entries shall capture: actor_id, action, team_id, location (if applicable), old_state, new_state, metadata, and server_timestamp.

### 7.9 Concurrency, Idempotency, and Race Conditions

- **FR-52**: The system shall support at least 20 simultaneous operational users with substantial headroom.
- **FR-53**: Critical state changes (location completion, remedial assignment, remedial completion, stage transition, final completion) shall be executed as atomic database transactions.
- **FR-54**: All operations shall be idempotent. Accidental duplicate submissions (e.g., tapping PASS twice) shall not create duplicate completion records. The second request shall return the already-completed state.
- **FR-55**: The database shall enforce unique constraints to prevent: duplicate location completions for the same team, duplicate stage transitions, and duplicate final completions.
- **FR-56**: Location eligibility shall be checked inside the transaction that records the completion, ensuring that concurrent submissions for the same team cannot both succeed.
- **FR-57**: Two Pavilion Operators shall not be able to release the same stage for the same team simultaneously; only one transition shall commit.

### 7.10 Timestamps and Network

- **FR-58**: All official event timestamps shall be generated by the database/server. Client-side clocks shall not be used for official timestamps.
- **FR-59**: Timestamps shall be stored internally as UTC and displayed to operators in Indian Standard Time (IST).
- **FR-60**: The UI shall indicate when an operation is still processing (loading state).
- **FR-61**: The UI shall never show a successful outcome before the server confirms the operation.
- **FR-62**: The UI shall prevent accidental duplicate submissions during the processing window.
- **FR-63**: Network request failures shall be surfaced clearly to the operator and shall allow safe retries.

---

## 8. Non-Functional Requirements

### Performance

- Team lookup and authorization check shall complete in under 0.2 seconds under normal event load.
- The system shall support at least 20 simultaneous operational users; architecture should be provisioned for 50+.
- The admin dashboard should refresh at a cadence sufficient for real-time event monitoring (Supabase Realtime or equivalent).

### Security

- Authorization enforced at the PostgreSQL RLS layer; frontend role checks are supplementary only.
- No service-role or privileged database credentials shall appear in frontend code or browser-accessible bundles.
- Managed authentication (Supabase Auth) shall be used. No custom credential systems.
- Participant data (names, roll numbers) shall be visible only to authenticated, authorized operators.
- Volunteer sessions shall support secure logout and appropriate session expiration.

### Reliability

- All critical state changes shall use database transactions.
- UI shall never display an optimistic success state; confirmation requires a server response.
- Safe retry behavior shall be implemented for transient network failures.
- Idempotent database operations shall prevent duplicate records caused by retries.

### Usability

- The volunteer interface shall be optimized for rapid operation on a mobile phone (large controls, minimal navigation, focused flows).
- Volunteers shall not be required to know or interpret routing rules; the system surfaces all decisions as clear prompts.
- Error messages shall distinguish between participant-facing messages (deliberately vague) and operator-facing messages (specific and actionable).

### Privacy

- Only operationally necessary participant data shall be stored: names and optional roll numbers.
- No unnecessary personal information shall be collected or retained.

---

## 9. Scope

### In Scope (MVP)

- Role-based authentication (Super Admin, Pavilion Operator, Location Operator)
- Individual volunteer accounts; account provisioning by Super Admin only
- Team management: CSV bulk import + individual team add/edit
- Route, stage, and location configuration
- Location operations: team lookup, identity verification, eligibility check, attempt recording, pass/fail recording, remedial assignment, completion recording
- Pavilion operations: team lookup, stage verification, stage release, physical card reconciliation, lost-card replacement, final completion recording
- Admin dashboard: live team overview, route/stage breakdown, remedial status, recent activity, final completion order, team history search
- Basic anomaly detection and flagging (read-only flag list in admin dashboard)
- Manual overrides with mandatory audit trail (Super Admin: full scope; Pavilion Operator: workflow-scoped)
- Immutable audit log
- Server-generated IST timestamps
- Concurrency and idempotency protections
- State machine enforcement at the database layer
- Database-stored remedial task mapping table
- Responsive web interface (mobile-first)

### Out of Scope (Future Enhancements)

- QR code on team cards and QR-assisted team lookup
- Numbered sticker serial tracking
- Live queue monitoring at stations
- Automatic throughput and time-per-stage statistics
- Push/alert notifications for anomalies
- Automated final ranking publication
- Printable reports
- Volunteer performance reports

---

## 10. Technology Stack

| Layer          | Technology                    | Rationale                                                        |
| -------------- | ----------------------------- | ---------------------------------------------------------------- |
| Frontend + API | Next.js                       | SSR + API routes in one framework; zero-config Vercel deployment |
| Database       | Supabase PostgreSQL           | Managed relational DB; built-in RLS, Auth, Realtime              |
| Authentication | Supabase Auth                 | Managed auth; no public sign-up; role-based                      |
| Authorization  | PostgreSQL Row Level Security | Backend-enforced; frontend role checks are supplementary         |
| Realtime       | Supabase Realtime             | Admin dashboard live updates                                     |
| Hosting        | Vercel                        | Free tier; zero-config Next.js deployment                        |

Both Supabase and Vercel free tiers comfortably support the event's scale (120 teams, ~50 concurrent users). Deployment cost is zero.

---

## 11. Dependencies

- Supabase project (PostgreSQL + Auth + Realtime)
- Vercel project (hosting)
- Internet connectivity at all event locations (full offline operation is not required)
- Completed remedial task mapping table (defined in Section 5 and to be seeded in the database before go-live)
- Team registration data available for CSV import before event day
- Volunteer account provisioning completed by Super Admin before event day

---

## 12. Constraints and Assumptions

### Constraints

- Deployment must be zero additional cost (Supabase free tier + Vercel free tier).
- Responsive web application only; no native mobile app.
- Full offline operation is not required. Internet connectivity is assumed at all event locations.
- Service-role credentials must never appear in the browser or frontend code.
- Official timestamps must be server-generated; client clocks are not trusted.

### Assumptions

- Stage 1 clues are distributed physically at the event start location. The system initializes all teams to Stage 1 eligible at event start. Pavilion app interactions are required only for Stage 2 and Stage 3 transitions.
- The remedial task mapping follows the positional rule stated in Section 5. This mapping is stored in the database as a configuration table, not hardcoded.
- Stage 1 failures result in no remedial assignment. The team's location status remains NOT_COMPLETED. Teams may re-queue at the same location (fresh 3-attempt window) or attempt the other Stage 1 location, with no system restriction.
- A pending remedial task for one location does not globally block a team from visiting other eligible locations in the same stage.
- Roll numbers are an optional field; they are displayed to operators when present and omitted when not.
- Completing a remedial task does not complete the original failed location. Both must be independently passed.

---

## 13. Risks and Open Questions

| Risk / Question                                                          | Likelihood | Impact | Mitigation                                                                                                     |
| ------------------------------------------------------------------------ | ---------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| Supabase free tier limits hit under peak event load                      | Low        | High   | Monitor usage in staging/pre-event; upgrade to Pro tier if usage approaches limits                             |
| Internet connectivity drops at a location mid-operation                  | Medium     | High   | UI must display pending state and allow safe retry; train volunteers not to refresh during processing          |
| Volunteer submits wrong Team ID and confirms a pass                      | Medium     | Medium | Require explicit confirmation step before committing any pass; Super Admin override flow with full audit trail |
| Two operators simultaneously process the same team at different stations | Low        | High   | Eligibility check inside the completion transaction; unique DB constraints prevent dual-commit                 |
| Volunteer account credentials compromised                                | Low        | High   | Managed auth with revocation; no shared station accounts; session expiration                                   |
| Discrepancy between physical card and database detected at Pavilion      | Medium     | Medium | Pavilion discrepancy log + admin review; database always authoritative                                         |
| Remedial task mapping misconfigured in database                          | Low        | High   | Seed and verify mapping table in staging before event day; include admin view of the mapping table             |

---

## 14. Tie-Breaking Rule

In the event of identical scores, teams are ranked by **fastest cumulative time**: the earliest official finish timestamp (server-generated, IST, second precision) recorded after Stage 3 verification at Pavilion. This timestamp is the authoritative ranking input and must not be modified after recording.

---

## 15. Appendix

### A. State Machine Summary

```
Location-level (per team per location):
NOT_STARTED → AUTHORIZED → PLAYING → PASS → COMPLETED
                                    ↓
                                  FAILED (Stage 2/3)
                                    ↓
                          REMEDIAL_REQUIRED
                                    ↓
                          REMEDIAL_COMPLETED
                                    ↓
                     (original location still incomplete → re-attempt)

Stage 1 FAILED → no remedial → team may re-queue or try other Stage 1 location
Remedial FAILED → no nested remedial → back to queue
```

### B. Error Message Reference

| Condition                             | Participant-facing | Operator-facing                                               |
| ------------------------------------- | ------------------ | ------------------------------------------------------------- |
| Team not found                        | —                  | `TEAM NOT FOUND — Check the Team ID.`                         |
| Location already completed            | —                  | `LOCATION ALREADY COMPLETED`                                  |
| Not authorized (wrong location/stage) | `Wrong Location`   | `NOT AUTHORIZED — Previous-stage requirements not satisfied.` |
| Pending remedial task                 | —                  | `REMEDIAL TASK REQUIRED — Assigned location: [X]`             |
| Card/database mismatch                | —                  | `VERIFICATION REQUIRED — Contact Pavilion/Admin.`             |

### C. Database Tables (Reference)

`teams`, `locations`, `route_stages`, `remedial_mappings`, `game_attempts`, `location_completions`, `remedial_assignments`, `stage_transitions`, `card_replacements`, `audit_log`, `anomaly_flags`

### D. Reference Documents

- `plan.md` — Full operational specification (same directory)
