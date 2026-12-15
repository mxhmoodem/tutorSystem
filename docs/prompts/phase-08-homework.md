# Phase 8 — Homework

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 8) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, the largest single module. **There's no AI anywhere** (#12):
- Auto-marking is a pure, deterministic comparison against the teacher's answer.
- The PDF import is rule-based extraction.
- Marks reach a pupil only through the column-gated views, after release.

**It runs in two parts: 8A database, logic and endpoint; 8B web.** Stop and report at the end of 8A.

---

## 1. Read first

1. **`CLAUDE.md`**: §4, §8 (DOMPurify for rendered HTML), §9 (column-level rules are views), §10, §14 (uploads), §16 (AADC: rank, averages, under-13 defaults).
2. **The plan:**
   - **Phase 8**;
   - decisions #12, #29, #49 (an Assignments ⇄ Analytics toggle, not a nav item), #50, #53 (centre teaching defaults), #56 (Up next), #58 (pupil list grouped by deadline), #59, #70 (an attempt counts on submit), #81 (KaTeX + MathLive);
   - these divergence rows: *Submission status*, *Question type names*, *Homework folders*, *Stored class standing*, *Class identity*, *Two clocks*.
3. **The reference:**
   - Part I §5 Homework: every table, the ten question types and their marking rules, the submission statuses, `attempt_count`, and the note on class standing;
   - `centre_settings.teaching_defaults`;
   - `file_links` entity types `assignment`, `question`, `answer`;
   - Part II: the *Homework (Phase 8)* views, and the matrix rows, which give pupils `v_my_*` only;
   - Part III: `POST /v1/homework/import-pdf`, and the RPC rows named in §3.2.
4. **Behavioural spec** (`../tutorSystem/`):
   - `Homework.jsx`, `mocks/homework.mock.jsx`;
   - `StudentDashboard.jsx` (Up next, the homework list);
   - `INVENTORY.md` §4 *Homework*.
   - The prototype counts an attempt on submit (`Homework.jsx` ~5659), which matches #70.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–7 are complete:
- the files pipeline;
- classes and enrolments;
- `v_student_scores`, whose homework series is still null;
- the privacy flags.

---

## 3. Scope

### 3.1 Tables (6)

| Table | Notes |
|---|---|
| `assignment_folders` | Creator-only RLS: a teacher's own filing |
| `assignments` | `available_from`, `time_limit_mins`, `attempts_allowed`, `allow_late`, `allow_review`, `hide_marks_until_released`, `settings`. Status `draft \| published \| closed`; "scheduled" is derived |
| `assignment_targets` | `class \| student`. No `group` target (#31) |
| `questions` | Ten types, plus `hint` |
| `submissions` | `attempt_count`, `started_at`, the `is_late` snapshot, `time_spent_mins`, `overall_feedback`, `marked_at`, `marks_released_at`. Status `not_started \| in_progress \| submitted \| marked \| returned` |
| `answers` | Plus `feedback` |

### 3.2 RPCs (5)

| RPC | Notes |
|---|---|
| `create_assignment` | |
| `assign_homework` | |
| `start_homework` | Refuses before `available_from`; after `due_at` unless `allow_late`; and once submitted attempts reach `attempts_allowed`. **Counts nothing** |
| `submit_homework` | **Counts the attempt.** Snapshots `is_late` and auto-marks the objective types |
| `release_marks` | Sets `marks_released_at`; status becomes `returned` |

### 3.3 Views (5)

| View | Notes |
|---|---|
| `v_homework_completion` | |
| `v_submission_summary` | |
| `v_submission_standing` | Rank only under `show_rank_to_students` and `rank_min_age`; the average only under `show_class_average_to_students` |
| `v_my_submissions`, `v_my_answers` | Marks and feedback withheld until released. **The only way a pupil reads them** |

`v_student_scores` gains its homework series.

### 3.4 Endpoint (1)

**`POST /v1/homework/import-pdf`:**
- deterministic, rule-based parsing into draft questions, with no model call;
- size limits and timeouts on every step;
- the upload goes through the files pipeline.

### 3.5 Email

Two templates: feedback returned, and the homework-due reminder. The reminder is **off by default for under-13s.**

### 3.6 Screens

From plan Phase 8 "UI":

**Teacher:**
- **the assignment builder:**
  - all ten question types, with KaTeX + MathLive for `expression` (#81);
  - the folders rail;
  - a settings panel seeded from the **centre's teaching defaults**, edited in Settings → Centre (#53);
  - PDF import;
- the marking queue, mark release, the returned-paper review;
- **homework analytics** as an **Assignments ⇄ Analytics** toggle in the Homework header (#49). The old `homework:analytics` id still deep-links.

**Pupil:**
- the **homework list, grouped by deadline:** Overdue · Due today · This week · Later · Not open yet (#58);
- the start page and attempt view (an optional countdown, off by default).

**Dashboard cards:**
- the teacher's to-mark queue;
- homework in the pupil's ranked **Up next** (#56);
- the pupil's recent feedback.

All counts come from views, never a second count.

---

## 4. Sequencing notes

- **The under-13 reminder default** is code now (AADC, CLAUDE.md §16). Per-user preferences arrive in Phase 11.
- **Up next (#56)** also pools reports. Those join in Phase 8b; leave them out until then.
- **Homework analytics charts:** if the plan's charts ruling is still open, stop before any chart and ask.
- **Materials attached to assignments** from the Materials library arrive in Phase 12c.

---

## 5. Out of scope

The resources library (Phase 12c), groups (deferred, #31), reports (8b), and the notification bell (11).

---

## 6. Part 8A — Database, logic and endpoint

**Work order:**
1. migrations with RLS;
2. RPCs, with auto-marking as a pure function in `packages/shared`, tested in isolation;
3. views;
4. typegen;
5. seeds: assignments in every state, one of each question type, held-back marks, a late submission, a pupil with no attempts left;
6. the endpoint;
7. tests.

**pgTAP:**
- isolation for all six tables;
- **teacher scope:** another teacher's pupils' submissions are invisible. This is the Phase 1 test waiting for this table;
- **a pupil can't read `score`, `marks_awarded`, `overall_feedback` or `feedback` directly**, only through `v_my_*` after release;
- folders are creator-only.

**Vitest:**
- auto-marking for **all ten question types:** `mcq`, `multi`, `truefalse`, `numeric`, `expression`; `fillblank` and `match` with proportional credit; `short_text`, `long_text` and `upload` teacher-marked. Marking is a pure function of the response and the teacher's answer;
- the teacher marking flow;
- marks hidden until released when held back;
- start refused before `available_from`, after the due date without `allow_late`, and once attempts are used;
- **opening an attempt without submitting leaves `attempt_count` unchanged;**
- rank is never returned to an under-13 or with the toggle off; the class average never with its flag off;
- the import endpoint's auth, validation and tenant cases, and size and timeout limits.

**Checkpoint 8A:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 8B — Web

- **Screens** (§3.6) through `features/homework/`, with containers and views.
- **Rendered question and feedback HTML** passes through DOMPurify at every call site.
- **Playwright:** a teacher sets homework; a pupil submits it and it auto-marks; the teacher marks the subjective answers and releases; the pupil sees the returned paper; and a scheduled assignment can't be started early.

---

## 8. Definition of done

**The plan's exit:** homework is set, submitted, auto-marked (objective types), teacher-marked (subjective types), released and returned to the student, and a scheduled assignment can't be started early.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-8-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the proportional-credit rules;
- the PDF parsing rules and limits;
- KaTeX and MathLive under the CSP;
- the charts ruling, if it was still open.
