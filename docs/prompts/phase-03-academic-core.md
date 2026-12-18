# Phase 3 — Academic core

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 3) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. This phase gives the platform classes, terms, sessions and enrolments, and it makes **teacher scope real**: `is_my_student()` stops being a stub.

**It runs in two parts: 3A database and API, 3B web.** Stop and report at the end of 3A. The founder commits it before asking for 3B.

---

## 1. Read first

1. **`CLAUDE.md`**: §4, §7, §8, §9 (RPC-only restricted writes, teacher scope), §10, §12, §13.
2. **The plan:**
   - **Phase 3**, the whole section;
   - decisions #2 (`activeTerm`), #23 (no join codes), #25, #31 (groups deferred), #33, #45 (teacher hero), #46 (class change requests), #55 (availability), #57 (teacher My Classes), #60 (pupil session view), #63 (class backgrounds), #67, #69, #73–#76;
   - these divergence rows: *Active term*, *Cover teacher*, *Session generation*, *Class join code*, *Class identity*, *Terms*, *Teaching availability*, *Student movement*, *Calendar export*. The prototype is wrong in those places: don't copy it.
3. **The reference:**
   - Part I §2 Academic: every table, and the notes between them;
   - §3: `grade_scales`, `grade_bands`;
   - §4: `staff_availability`, `staff_blackout_dates`.
   - Part II: `is_my_student()` (cover counts only for the dates it covers); the **Academic (Phase 3)** views and `v_attendance_summary`; the matrix row for every table here.
   - Part III: *Calendar*, *Classes* (`PUT /v1/classes/:id/background`, and the note under it), and the RPC rows named in §3.2.
4. **The class-covers kit:**
   - `../tutorSystem/class-covers-kit/class-covers-kit/` (its `CLAUDE_CODE_PROMPT.md` and code);
   - the prototype port `../tutorSystem/classCovers.jsx`.
   - **Where the kit's prompt disagrees with the reference, the reference wins:**
     - the path is `PUT /v1/classes/:id/background`;
     - the write goes through `set_class_background()`;
     - it isn't audited;
     - the columns are created in this phase's `classes` migration, not by an `ALTER`;
     - no git branch is created.
5. **Behavioural spec** (`../tutorSystem/`):
   - `AdminPages.jsx`: `AdminClassesPage`, `AddClassPage`, `ClassDetailPage`, `SubjectDetailPage`, `AdminSchedulePage`;
   - `TeacherPages.jsx`: `TeacherClassesPage`, `ClassDetailPage`, `TeacherTimetablePage`;
   - `StudentDashboard.jsx`: My Classes, Sessions and the session view;
   - `ClassRequests.jsx`; `TeacherDashboard.jsx` (hero); `AdminDashboard.jsx` (cards); `Settings.jsx` (Teaching availability);
   - `INVENTORY.md` §4 *Classes & Scheduling* and *Students & Enrolment*;
   - `docs/UI-COMPONENT-INVENTORY.md` §3–§4.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–2 are complete. In particular:
- `is_my_student()` is still the Phase 1 stub returning `false`;
- `profiles.calendar_token` exists;
- the files pipeline and outbox work.

---

## 3. Scope

### 3.1 Tables (20)

| Group | Tables |
|---|---|
| Taxonomy | `subjects`, `grade_scales`, `grade_bands`, `class_dimensions`, `tags`, `taggables` |
| Calendar | `terms` (stored `is_active`, one per centre, partial unique index), `term_breaks`, `rooms` |
| Classes | `classes` (with `kind`, `hourly_rate`, `cover_preset_id`, `cover_icon_id`), `class_settings`, `class_schedules`, `class_cover`, `class_change_requests` |
| Delivery | `sessions`, `enrolments`, `attendance_records`, `waiting_list_entries` |
| Availability | `staff_availability`, `staff_blackout_dates` |

**Rules on these tables:**
- **Teachers have no UPDATE policy on `classes`** (#67).
- `attendance_records` gets its policies now, but nothing writes it until Phase 4's `submit_register`.
- **Groups are deferred (#31):** there's no `groups` table, and class dimensions are `class_dimensions` rows.

### 3.2 RPCs (11), helper and trigger

**Centre admin:**
- `set_active_term` (audited)
- `enrol_student` (capacity and `plan_limit(max_students)`, with a row lock)
- `withdraw_enrolment`
- `regenerate_sessions`: from today to the class's term end, within each schedule's effective dates, skipping `term_breaks`
- `set_class_cover` (audited)
- `decide_class_change_request` (audited; a decline needs its note)
- `offer_waiting_list_place`

**Teacher:** `request_class_change` (audited); `set_class_background` (centre admin or the class's own teacher, never a cover teacher).

**Any user:** `rotate_calendar_token`. **Student:** `my_staff`, covering teachers and cover teachers here; Phase 9 adds conversations.

**Helper:** replace the stub with the real **`is_my_student()`**: the caller teaches the pupil's class, or covers it on today's date through a `class_cover` row.

**Trigger:** a `classes` INSERT creates one `class_settings` row.

### 3.3 Views (5)

`v_class_summary`, `v_enrolment_status`, `v_effective_teacher`, `v_student_movement`, `v_attendance_summary` (empty until Phase 4).

### 3.4 Endpoints (2)

**`GET /v1/calendar/:token.ics`:**
- Unauthenticated by design: the URL is the credential.
- Returns only session times, titles and rooms. **Never pupil names.**
- Rate-limited through `rate_limit_counters`.

**`PUT /v1/classes/:id/background`:**
- Validates the body against the shared registry (`validateCoverSelection`).
- Calls `set_class_background()` with the caller's session.
- Refuses unknown ids, extra fields and non-object bodies, writing nothing.

### 3.5 Class-covers kit (#63)

1. Port the kit into place:
   - `packages/shared/src/class-covers/`: registry, validation, resolver and tests;
   - `apps/web/src/components/class-cover/`: `CoverArt`, `ClassCover`, `CoverPicker`, and `CoverGallery` as a **story only**, not a route;
   - `scripts/class-covers/`.
2. Imports use `@klasio/shared`.
3. **Token pass:** replace every `var(--x, fallback)` in the kit's CSS with All Aces tokens. That removes the `#5b21fb` and slate fallbacks.
4. The eight cover palettes in `palettes.ts` are the one recorded exception to "no hex outside tokens.css".
5. Read path: one resolver (`classCover(cls)`) on the class view model, deterministic per class id. An id later dropped from the registry falls back to the subject default.

### 3.6 Screens

Every screen in plan Phase 3 "UI":
- the 3-step **create-class flow** with inline dimensions, which warns (never blocks) on availability or a double booking;
- the class list, and the **class detail workspace**: a hero banner with the background picker, plus tabs;
- enrolment management and the term picker;
- the admin schedule grid with cover, where the cover picker ranks by who's free;
- the **class change request** form, with the teacher's own requests on My Classes and in class Settings;
- the admin **Requests** view, with a nav badge and create-class prefilled from a request;
- the teacher availability editor, plus the admin's view and override;
- cohort tags and the waiting list (capability-gated);
- Subjects list and subject detail;
- teacher My Students and My Classes (#57);
- **student My Classes** (class cards with the background) and **student Sessions**, with the calendar-feed link and the read-only session view (#60).

**Dashboard cards** from plan Phase 3:
- today's sessions, the **teacher hero**, the timetable strip;
- class requests waiting, enrolment and capacity, net movement;
- the alert strip.

Charts are an open ruling: no chart primitive in this phase.

---

## 4. Sequencing notes

- **Teacher hero:** the "on leave" and "register overdue" states arrive with Phase 4 (`staff_leave`, `v_session_state`). Build the full state machine now. Those two states read nothing yet, and say so in a `// Ref:` comment.
- **The student session view fills in by accretion:**
  - the pupil's own mark: Phase 4;
  - homework set in the lesson: Phase 8;
  - the shared lesson summary: Phase 12b;
  - student-visible files: Phase 12c.

  Leave those sections out, rather than showing placeholders with invented data.
- **The alert strip's money alerts** arrive with invoicing (Phase 7).
- **Phase 1 teacher-scope tests:** those deferred until `is_my_student()` was real now run here, for `students`, `student_guardians`, `emergency_contacts` and `read_student_health()`.

---

## 5. Out of scope

- `staff_leave`, registers and timesheets (Phase 4).
- Announcements (Phase 5).
- `student_targets` (Phase 6), even though the prototype puts a target on the enrolment.
- The class stream (Phase 9).
- Analytics tabs: the class has **one Progress tab** (#49), whose content arrives in Phase 6.

---

## 6. Part 3A — Database, API and the shared kit

Work through these in order:
1. migrations (RLS in the same file; FK ordering);
2. the real `is_my_student()`;
3. RPCs and the trigger;
4. views;
5. typegen;
6. seeds: Bright Minds subjects, scales, terms with a half-term break, rooms, classes with schedules and generated sessions, enrolments, an active cover, an open change request, availability rows;
7. the two endpoints;
8. the `packages/shared` kit module;
9. tests.

**pgTAP:**
- isolation for all 20 tables;
- **teacher scope:** another teacher's pupils are invisible, and **cover grants access only for the covered dates**, so a past or future cover grants nothing today;
- a direct teacher UPDATE of any `classes` column is refused;
- `set_class_background` permissions;
- `my_staff()` returns exactly the caller's teachers and cover teachers;
- one active term per centre;
- audit rows for every audited RPC.

**Vitest:**
- `regenerate_sessions` skips term breaks and stops at the term end;
- enrolment is refused above the plan's student cap, and under a concurrent race;
- class change requests: visible to the requester and admins only; a `new_class` request with no class is accepted; a class-scoped kind without a class is refused; a decline without a note is refused;
- availability rows are editable by their owner and a centre admin only, and never refuse a class assignment;
- every endpoint case, including registry validation;
- the calendar feed carries no pupil names, and a rotated token revokes the old URL.

**Checkpoint 3A:** `supabase db reset` clean, `supabase test db` and `npm run test` green. Report, then stop.

---

## 7. Part 3B — Web

- **Screens** (§3.6) as thin routes over `features/<domain>/`, with containers and views (#74), and the loading, empty and error states.
- **Components:** the kit's components, plus any primitive these screens need, each to the inventory's §6 checklist, with stories.
- **Dates:** the date and time inputs are React Aria fields locked to en-GB (#76).
- **Playwright:**
  - an admin creates a class and enrols pupils;
  - a cover assignment changes the schedule's teacher for its date range only;
  - a teacher's change request appears in the admin queue;
  - a pupil sees their class cards and sessions.

---

## 8. Definition of done

**The plan's exit:**
- An admin can create a class and enrol students.
- The active term resolves to one value everywhere.
- A cover assignment changes the effective teacher on the schedule for its date range only.
- A teacher's change request lands in the admin queue.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green with A vs B cases for every new table;
- audit assertions for every audited RPC;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works against real data;
- seeds updated;
- `docs/PHASE-3-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the session-regeneration rules for edited schedules;
- the advisory-warning thresholds;
- anything ambiguous between the kit's prompt and the reference.
