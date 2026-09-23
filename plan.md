# Scotland Yard Round 1 — Operations Application Plan

## 1. Purpose

This document specifies a secure, database-backed web application for operating Round 1 of the Scotland Yard campus event at NITK Surathkal.

The application is for authorized event staff only. Participants must not have access.

The system maintains the authoritative digital record of team progress while physical team cards and location stickers remain part of the game experience.

It must support:

- team identity and route verification;
- location eligibility checks;
- game attempt and result recording;
- mandatory remedial tasks after failed locations;
- stage progression;
- Pavilion checkpoint verification;
- lost-card reconstruction;
- anti-sticker-transfer verification;
- concurrent writes from 20+ users;
- immutable/auditable operational history;
- role-based access control;
- controlled administrative overrides.

---

## 2. Event Model

Round 1 is a team event with approximately 120 teams, three participants per team, six game locations, three routes, and three stages.

Routes:

| Route | Stage 1 | Stage 2 | Stage 3 |
|---|---|---|---|
| White | A1 + A2 | B1 + B2 | C1 + C2 |
| Milk | B1 + B2 | C1 + C2 | A1 + A2 |
| Dark | C1 + C2 | A1 + A2 | B1 + B2 |

Locations:

| Code | Location |
|---|---|
| A1 | STEP |
| A2 | Student Activity Centre (SAC) |
| B1 | LHC-D |
| B2 | New Sports Complex |
| C1 | CSE Department |
| C2 | Silver Jubilee Auditorium (SJA) |

Every team starts at LHC-C.

A stage consists of two locations. The two locations may be visited in either order.

After both locations in a stage are legitimately completed, the team returns to Pavilion to receive the next pair of clues.

---

## 3. Authoritative Sources of Truth

The system must distinguish between:

1. **Identity** — which team and participants are present.
2. **Eligibility** — whether the team is allowed to play at a location.
3. **Game outcome** — what happened at the location.
4. **Progress state** — what the team has legitimately completed.
5. **Physical evidence** — stickers/stamps on the team card.
6. **Audit history** — the chronological record of system actions.

The database is authoritative.

The physical card is participant-facing evidence and a convenient visual checkpoint.

A sticker alone must never be accepted as proof of completion.

---

# 4. Application Architecture

The application should be a responsive web application, not a native mobile application.

Volunteers open it in a browser on phones, tablets, or laptops.

Recommended architecture:

```text
Volunteer device
      ↓
Responsive web application
      ↓
Authentication / authorization
      ↓
Supabase PostgreSQL
      ↓
Realtime updates where useful
```

Recommended implementation:

- Frontend: React / Next.js or equivalent.
- Backend/database: Supabase PostgreSQL.
- Authentication: Supabase Auth.
- Authorization: PostgreSQL Row Level Security.
- Realtime: Supabase Realtime where useful.
- Hosting: Vercel, Netlify, or another managed web host.
- Official timestamps: server/database-generated time.

Firebase is also technically suitable, but the requirements in this document should remain database-provider-independent.

---

# 5. User Roles

## Super Admin

Full control.

Can:

- create/import teams;
- manage users;
- configure routes and locations;
- view all teams;
- view all history;
- perform controlled corrections;
- issue replacement cards;
- resolve exceptional cases;
- inspect audit logs;
- access final results.

## Pavilion Operator

Can:

- search teams;
- verify participant identity;
- view progress;
- verify stage completion;
- release the next stage;
- handle lost-card replacement;
- handle authorized exceptions.

## Location Operator

Can access only the assigned station.

Can:

- search Team ID;
- verify team identity;
- see whether the team is authorized;
- record game attempts;
- record pass/fail;
- assign the configured remedial task after failure;
- record successful completion.

Ordinary volunteers must not be able to arbitrarily edit historical records.

---

# 6. Authentication and Security

Authentication is mandatory.

There must be:

- no public account creation;
- no participant accounts;
- no anonymous operational access;
- no privileged credentials in frontend code.

Use managed authentication such as Supabase Auth.

Every user receives a role and, for station operators, a station assignment.

Security must be enforced at the backend/database layer. Hiding an admin button in the frontend is not sufficient.

If Supabase is used, Row Level Security should restrict database operations according to role and station.

Service-role credentials must never be exposed to browsers.

Participant information must be minimized and accessible only to authorized staff.

Volunteer sessions should support secure logout and appropriate session expiration.

---

# 7. Team Identity

Each team has a unique Team ID such as:

```text
W001
M014
D027
```

The route is derived from the prefix but should also be stored explicitly.

Each team has exactly three registered participants.

At a station or Pavilion:

1. Ask for Team ID.
2. Confirm all three members are physically present.
3. Ask for participant names.
4. Verify names against the registration record/college IDs.

The application can display the registered names to authorized volunteers after the Team ID is entered.

A team cannot continue with fewer than three members.

---

# 8. Team Card

Each team receives a physical card containing:

- Team ID;
- route identifier;
- six completion slots:
  - A1
  - A2
  - B1
  - B2
  - C1
  - C2.

Each location has its own completion sticker.

The card is intentionally participant-facing and simple.

The application does not rely on the card to determine eligibility.

---

# 9. State Machine

The system must model progress as controlled state transitions rather than a collection of editable checkboxes.

Typical states include:

```text
NOT_STARTED
AUTHORIZED
PLAYING
FAILED
REMEDIAL_REQUIRED
REMEDIAL_COMPLETED
COMPLETED
STAGE_COMPLETE
FINISHED
```

Only valid transitions may occur.

For example:

```text
AUTHORIZED
    ↓
PLAYING
    ↓
COMPLETED
```

or, after exhausting attempts:

```text
PLAYING
    ↓
FAILED
    ↓
REMEDIAL_REQUIRED
    ↓
REMEDIAL_COMPLETED
    ↓
AUTHORIZED_TO_REATTEMPT
    ↓
COMPLETED
```

The backend must enforce these transitions.

---

# 10. Terminology: Remedial Task

The participant-facing word "recovery" is ambiguous.

The application should use:

**Remedial Task**

A remedial task is an additional mandatory activity assigned when a team exhausts its allowed attempts at a location.

It is not a replacement for the failed location.

Example:

```text
W001 fails B1.

Remedial task assigned:
A2.

W001 completes A2 as a remedial task.

B1 is STILL incomplete.

W001 must return to B1 and pass B1.

Only then can B1 be considered complete.
```

The database must preserve this distinction.

---

# 11. Location Authorization

When a team arrives, the volunteer enters the Team ID.

The application determines:

- route;
- current stage;
- expected locations;
- previous-stage requirements;
- whether this location is valid;
- whether it was already completed;
- whether a remedial task is pending;
- whether the team is authorized to play.

Example: White route at B1.

```text
Current stage: 2

A1 = COMPLETE
A2 = COMPLETE

B1 = NOT COMPLETE
B2 = NOT COMPLETE
```

Result:

```text
B1 → AUTHORIZED
```

If A1 or A2 is incomplete:

```text
B1 → NOT AUTHORIZED
```

Participant-facing response:

> Wrong Location

No correct destination should be revealed.

For Stage 1, there is no previous stage to verify. A team is eligible for either location belonging to its Stage 1 route, subject to identity and duplicate-completion checks.

---

# 12. Game Attempts

Each normal location game allows a maximum of three consecutive attempts.

Record each attempt:

```text
team_id
location
attempt_number
result
operator_id
server_timestamp
```

Example:

```text
B1 / W001

Attempt 1: FAIL
Attempt 2: FAIL
Attempt 3: PASS
```

If the team passes:

1. Record the completion.
2. Generate the server timestamp.
3. Issue the physical sticker.
4. Update the team state.

If the team fails all three:

1. Record the failure.
2. Create a remedial assignment.
3. Do not issue a completion sticker.
4. Tell the team where its remedial task is.
5. Set the team state to `REMEDIAL_REQUIRED`.

---

# 13. Remedial Assignment

Remedial assignment rules must be deterministic and stored in the system.

Example:

```text
failed_location = B1
remedial_location = A2
```

The exact mapping must be finalized before implementation.

A volunteer should never have to remember or invent the assignment.

The team record must show the pending remedial task wherever the team is searched.

A remedial completion does not automatically complete the original failed location.

---

# 14. Physical Sticker Issuance

The operational sequence must be:

```text
Game PASS
    ↓
Write successful completion to database
    ↓
Generate server timestamp
    ↓
Confirm successful write
    ↓
Issue physical sticker
```

A completion sticker must not be issued before the successful completion has been committed to the authoritative record.

Optional stronger control: give every sticker a unique serial number and record that serial against the completion.

---

# 15. Preventing Sticker Transfer

Teams may exchange stickers.

Therefore:

**Sticker = physical evidence.**

**Database = authoritative evidence.**

Example:

W001 legitimately completes B1:

```text
W001 → B1 → PASS
```

W001 gives the B1 sticker to W002.

W002 reaches Pavilion.

The database says:

```text
W002 → B1 → NOT COMPLETED
```

Therefore the sticker is not accepted.

The same rule applies at every location and Pavilion.

---

# 16. Lost Team Card

A lost card must not erase legitimate progress.

Pavilion authenticates the team and retrieves its database state.

Example:

```text
W001

A1 ✓
A2 ✓
B1 ✓
B2 ✓
C1 —
C2 —
```

Pavilion may issue a replacement card with the verified completed slots.

The replacement must be marked as such.

The event must record:

```text
team_id
reason
issued_by
timestamp
replacement_number
```

The database remains authoritative.

---

# 17. Pavilion Workflow

When a team returns:

### Identity

Verify Team ID and all three members.

### Digital verification

Retrieve the current team state.

### Stage verification

Confirm both locations required for the current stage are complete.

### Physical verification

Compare the card's stickers against the digital state.

Normal case:

```text
Database: complete
Card: sticker present
```

If both agree, proceed.

If database says complete but sticker is missing, the database remains authoritative and the discrepancy can be logged.

If a sticker exists but the database says incomplete, the sticker is not accepted as proof. Escalate if necessary.

### Stage transition

Once the stage is complete:

1. Record stage completion.
2. Record the Pavilion operator.
3. Record server timestamp.
4. Release the next two clues.

---

# 18. Final Completion

After Stage 3, the team returns to Pavilion.

Pavilion verifies the final two required locations.

Only after verification is the official finish recorded.

Use a server-generated timestamp with second-level precision.

Example:

```text
2026-09-23 14:37:18 IST
```

The final tie-breaking rule must be defined before implementation.

---

# 19. Database Model

A relational database is preferred.

Suggested tables:

## `teams`

```text
id
team_id
route
participant_1
participant_2
participant_3
current_stage
current_state
created_at
updated_at
```

## `locations`

```text
id
code
name
stage_group
active
```

## `route_stages`

```text
route
stage_number
location_1
location_2
```

## `game_attempts`

```text
id
team_id
location
attempt_number
result
operator_id
created_at
```

## `location_completions`

```text
id
team_id
location
completion_type
completed_at
operator_id
```

Possible completion types:

```text
NORMAL
REMEDIAL
```

## `remedial_assignments`

```text
id
team_id
failed_location
remedial_location
status
assigned_at
completed_at
assigned_by
completed_by
```

## `stage_transitions`

```text
id
team_id
stage_number
status
timestamp
operator_id
```

## `card_replacements`

```text
id
team_id
reason
replacement_number
issued_by
issued_at
```

## `audit_log`

```text
id
actor_id
action
team_id
location
old_state
new_state
metadata
created_at
```

---

# 20. Current State vs Event History

The system needs both.

## Current state

Used for fast operational decisions.

Example:

```text
W001
Current stage: 2
Current state: READY
```

## Event history

Used for audit and dispute resolution.

Example:

```text
10:14:23 A1 PASS
10:21:07 A2 PASS
10:21:10 Stage 1 COMPLETE
10:42:11 B1 FAIL
10:42:15 Remedial task A2 ASSIGNED
10:51:32 A2 REMEDIAL PASS
11:03:17 B1 PASS
11:09:04 B2 PASS
11:09:10 Stage 2 COMPLETE
```

The current state should be derived or updated from validated events.

The event history should be append-only from normal volunteer interfaces.

---

# 21. Concurrency

The application must support at least 20 simultaneous operational users and should be provisioned with substantial headroom.

Expected concurrent activity:

- six location stations writing simultaneously;
- Pavilion reading and writing;
- multiple volunteers searching teams;
- multiple users viewing the same team;
- administrative monitoring.

The backend must support concurrent writes without requiring volunteers to wait for other stations.

Critical state changes must use transactions or equivalent atomic database operations.

Examples requiring atomicity:

- marking a location complete;
- assigning a remedial task;
- completing a remedial task;
- transitioning a stage;
- recording final completion.

---

# 22. Idempotency

Accidental duplicate submissions must be safe.

If a volunteer taps `PASS` twice:

- only one valid completion should exist;
- the second request should return the already-completed state;
- it must not issue two logical completions.

Likewise, two Pavilion operators must not be able to release the same next stage twice.

Unique database constraints and transactional state transitions should enforce this.

---

# 23. Race Conditions

The system must handle:

### Same team at two stations

A location must verify current eligibility before allowing the game.

### Same location submitted twice

The second completion must be rejected or treated as already completed.

### Two operators processing the same team

Only one valid state transition may commit.

### Remedial completion racing with another action

The database must reject invalid transitions.

### Duplicate Pavilion transition

Only one stage-release transition may succeed.

The frontend must not be trusted to enforce these rules by itself.

---

# 24. Server-Side Timestamps

Official event timestamps must be generated by the database/server.

Do not trust the phone's local clock.

The system should display timestamps in Indian Standard Time.

All official timestamps should be stored in a timezone-safe format, preferably UTC internally, and converted to IST for display.

---

# 25. Audit Logging

Every important state change must produce an audit entry.

Examples:

```text
W001 / B1 / PASS / 14:32:18 / station-B1-03
W001 / B1 / FAIL / 14:35:42 / station-B1-03
W001 / B1 / REMEDIAL_ASSIGNED / A2 / 14:35:45
W001 / A2 / REMEDIAL_PASS / 14:51:32
W001 / CARD_REPLACED / 15:12:04 / pavilion-02
```

Ordinary volunteers must not be able to delete or rewrite audit history.

Administrative corrections must create new audit records describing the correction.

---

# 26. Volunteer Error Handling

The UI must make common errors obvious.

### Team not found

```text
TEAM NOT FOUND
Check the Team ID.
```

### Already completed

```text
LOCATION ALREADY COMPLETED
```

### Wrong location

Participant-facing:

> Wrong Location

Volunteer-facing:

```text
NOT AUTHORIZED
Previous-stage requirements are not satisfied.
```

### Pending remedial task

```text
REMEDIAL TASK REQUIRED
Assigned location: A2
```

### Card/database mismatch

```text
VERIFICATION REQUIRED
Contact Pavilion/Admin.
```

Volunteers should not be given arbitrary editing controls to resolve these conditions.

---

# 27. Manual Overrides

Real-world events require exception handling.

Examples:

- incorrect Team ID entered;
- genuine operator mistake;
- lost card;
- incorrect game result;
- registration correction;
- duplicate record.

Only authorized administrators may override state.

Every override must record:

- operator;
- timestamp;
- original state;
- new state;
- reason.

Never silently modify historical records.

---

# 28. Security Threat Model

The application should explicitly defend against:

### Participants accessing the system

Prevented by authentication and authorization.

### Participants discovering API endpoints

Database-level authorization must still deny them.

### Volunteers accessing other stations

Station-level permissions must restrict access.

### Sticker swapping

Prevented because the database, not the sticker, determines legitimate progress.

### Lost cards

Progress reconstructed from the authoritative database.

### Duplicate submissions

Prevented by idempotent operations and database constraints.

### Manual URL manipulation

Backend authorization must validate role and station rather than trusting URL parameters.

### Leaked credentials

Use managed authentication, avoid shared privileged passwords where practical, and revoke compromised accounts.

### Service-role key exposure

Never expose service-role credentials to the browser.

---

# 29. Participant Privacy

Only operationally necessary participant information should be stored.

Recommended:

- Team ID;
- participant names;
- required registration/identity reference.

Avoid storing unnecessary personal information.

Participant information must be visible only to authorized operators.

---

# 30. Network Assumption

The event assumes internet connectivity at all operating locations.

Full offline operation is not required.

However, temporary request failures must be handled safely.

The UI must:

- show when an operation is still processing;
- prevent accidental duplicate submissions;
- never show a successful state before the server confirms it;
- allow safe retries.

---

# 31. Interface Requirements

The volunteer interface should be optimized for rapid operation on a phone.

Location workflow:

```text
Enter Team ID
      ↓
Verify Team
      ↓
Show eligibility
      ↓
Start game
      ↓
Record attempt/result
      ↓
Record completion or remedial assignment
      ↓
Issue sticker
```

Use large controls.

Avoid unnecessary tables and navigation.

Pavilion may use a more information-dense interface.

---

# 32. Location Screen Example

For B1:

```text
B1 — LHC-D

Team ID
[ W001 ]

[ CHECK TEAM ]

WHITE ROUTE
Stage 2

Previous Stage
✓ A1
✓ A2

B1
NOT COMPLETED

AUTHORIZED TO PLAY

[ START GAME ]
```

After three failed attempts:

```text
B1 — W001

ATTEMPTS EXHAUSTED

REMEDIAL TASK:
A2

B1 remains incomplete.

[ CONFIRM REMEDIAL ASSIGNMENT ]
```

After a successful pass:

```text
B1 — W001

PASS CONFIRMED

Official time:
14:32:18

Database record saved.

Issue B1 sticker.
```

---

# 33. Pavilion Screen Example

```text
PAVILION

Team ID
[ W001 ]

WHITE ROUTE
Current Stage: 2

A1 ✓
A2 ✓

B1 ✓
B2 ✓

Stage 2 COMPLETE

Card verification:
B1 sticker ✓
B2 sticker ✓

[ RELEASE STAGE 3 ]
```

If the card is lost:

```text
PHYSICAL CARD NOT PRESENT

Digital progress:
A1 ✓
A2 ✓
B1 ✓
B2 ✓

[ ISSUE REPLACEMENT CARD ]
```

---

# 34. Admin Dashboard

The admin dashboard should provide:

- total teams;
- teams by route;
- teams by stage;
- teams currently in remedial status;
- station activity;
- recent completions;
- recent failures;
- card replacements;
- anomalies;
- final completion order.

It should be possible to search any team and inspect its complete event history.

---

# 35. Anomaly Detection

The system should flag unusual states for organizer review.

Examples:

- simultaneous activity at conflicting locations;
- duplicate completion attempts;
- completion without valid authorization;
- remedial completion without assignment;
- stage transition before both locations are complete;
- final completion before Stage 3 completion;
- repeated administrative overrides.

An anomaly should trigger review, not automatic disqualification.

---

# 36. Data Integrity Rules

The backend must enforce at least these rules:

1. Every team has exactly one route.
2. Every team has exactly three registered members.
3. A team cannot normally complete a location outside its current stage.
4. A remedial location is allowed only when explicitly assigned.
5. A location cannot receive multiple normal completion records.
6. A remedial task cannot be completed without an assignment.
7. Completing a remedial task does not complete the original failed location.
8. Both locations in a stage must be complete before the stage is complete.
9. The next stage cannot be released before the current stage is complete.
10. Final completion cannot occur before Stage 3 is complete.
11. Official timestamps are server-generated.
12. Ordinary volunteers cannot rewrite historical records.
13. Duplicate submissions cannot create duplicate state transitions.

---

# 37. Recommended MVP

The first production version should include:

### Authentication

- volunteer login;
- station roles;
- Pavilion role;
- admin role.

### Team management

- import/create teams;
- route assignment;
- three-member registration.

### Location operations

- Team ID lookup;
- identity verification;
- eligibility check;
- previous-stage verification;
- attempt recording;
- pass/fail recording;
- remedial assignment;
- completion recording.

### Pavilion

- team lookup;
- stage verification;
- next-stage release;
- lost-card reconstruction;
- exception escalation.

### Admin

- live team overview;
- full event history;
- audit log;
- controlled overrides.

### Security

- authentication;
- role-based authorization;
- database-level access control;
- secure secrets;
- audit trail.

---

# 38. Future Enhancements

Potential later additions:

- QR code on team cards;
- QR-assisted team lookup;
- numbered sticker tracking;
- live queue monitoring;
- automatic throughput statistics;
- anomaly alerts;
- automatic final ranking;
- printable reports;
- volunteer performance reports.

These should not be prerequisites for the first version.

---

# 39. Core Operational Philosophy

The application should remove rule interpretation from the volunteer's job wherever possible.

Instead of asking:

> "Is W001 allowed to play B1? Did they finish Stage 1? Do they have a pending remedial task?"

the application should answer:

```text
W001
WHITE ROUTE
STAGE 2

✓ Identity verified
✓ A1 complete
✓ A2 complete
✓ No pending remedial task
✓ B1 not yet complete

AUTHORIZED TO PLAY
```

After a failure:

```text
W001
B1

Three attempts exhausted.

REMEDIAL TASK:
A2

B1 remains incomplete.

CURRENT STATE:
REMEDIAL_REQUIRED
```

The application therefore functions as an **event state machine and operational control system**, not merely a digital scoreboard.

---

# 40. Final System Model

```text
                         LHC-C
                           |
                    Team receives clues
                           |
                           v
                  +-------------------+
                  | Location Station  |
                  +-------------------+
                           |
                    Authenticate team
                           |
                    Verify 3 members
                           |
                    Check team state
                           |
                    Check eligibility
                           |
                    +------+------+
                    |             |
                  DENY          ALLOW
                    |             |
              "Wrong Location"    v
                              Play game
                                  |
                           Up to 3 attempts
                                  |
                         +--------+--------+
                         |                 |
                       PASS              FAIL
                         |                 |
                 Record + timestamp   Record failure
                         |                 |
                   Issue sticker     Assign remedial task
                         |                 |
                         |          Complete remedial task
                         |                 |
                         |          Return to failed location
                         |                 |
                         +--------+--------+
                                  |
                         Both locations complete?
                                  |
                           +------+------+
                           |             |
                          NO            YES
                           |             |
                        Continue       Pavilion
                                         |
                                  Verify database
                                  Verify card
                                         |
                                  Release next clues
                                         |
                                      Next stage
                                         |
                                    Stage 3 complete
                                         |
                                      Pavilion
                                         |
                                  Verify final state
                                         |
                              Record official finish
```

The fundamental architecture is:

**Database = source of truth**

**Web application = controlled interface**

**Physical card = participant-facing evidence**

**Audit log = historical proof**

**Authentication/authorization = access boundary**

**State machine = rule enforcement**

**Transactions/constraints = concurrency and integrity protection**

The implementation should be designed around these principles from the beginning rather than attempting to retrofit them onto a spreadsheet later.
