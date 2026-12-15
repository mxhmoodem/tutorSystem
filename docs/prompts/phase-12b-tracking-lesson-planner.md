# Phase 12b — Tracking + Lesson Planner

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 12b) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, teacher working tools.
- **Trackers** are internal working data: pupils never read them. A score column can count as an assessment, so marks are never typed twice.
- **Lessons** are reusable content. A **planned lesson** delivers one to one class on one date (#47).
- A pupil sees a planned lesson's summary only when the teacher shares it (#60).

---

## 1. Read first

1. **`CLAUDE.md`**: §8, §9 (column-level rules are views), §12.
2. **The plan:**
   - **Phase 12b**;
   - decisions #47 (lessons vs planned lessons), #49, #50 (a tracker column counts as an assessment), #60 (pupil session view: the shared lesson summary);
   - these divergence rows: *Keys and data shapes* (tracker cells are keyed by `student_id`), *Grade taxonomies* (a `grade` column names a `grade_scale_id`), *Assessment results*, *Class identity* (join by class id).
3. **The reference:**
   - Part I §7 Tracking & lesson planning: `trackers`, `tracker_columns` (seven kinds), `tracker_entries`, `lessons`, `lesson_plans`;
   - `assessments.tracker_column_id` (§3);
   - Part II: `v_my_lesson_plans` and the matrix rows;
   - Part III: `fork_lesson`.
4. **Behavioural spec** (`../tutorSystem/`):
   - the teacher Tracking Hub → Detail in `TeacherPages.jsx` (spreadsheet grid, keyboard navigation, settings slide-over);
   - `lessons.jsx`, `mocks/lessonPlanner.mock.jsx`;
   - `INVENTORY.md` §4 *Tracking & Lesson Planner*.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–12 are complete: assessments and results, classes and sessions, and the pupil session view (#60).

---

## 3. Scope

### 3.1 Tables (5)

| Table | Notes |
|---|---|
| `trackers` | Includes `description` |
| `tracker_columns` | Seven kinds: score, checkbox, select, rating (1–5), text, grade, date. Plus `options`, `grade_scale_id`, `counts_as_assessment`, `assessed_on` |
| `tracker_entries` | UNIQUE (column, student), upserted |
| `lessons` | Reusable content: no class, no date |
| `lesson_plans` | `lesson_id`, class, date, `notes`, `reflection`, `share_with_class` (default off). UNIQUE (class, date) |

### 3.2 RPC, triggers and view

- **RPC:** `fork_lesson`. It copies the lesson and repoints only this delivery.
- **Triggers:**
  - flagging a `tracker_columns` row `counts_as_assessment` creates an `assessments` row (`tracker_column_id`);
  - writes to such a column's `tracker_entries` upsert `results` by `student_id`.
- **View:** `v_my_lesson_plans`. It returns the lesson's title, topic and objectives **only when** `share_with_class` is on, and never the notes, structure or reflection.
- **Trackers have no view:** the grid reads directly. Keep cell writes cheap.

### 3.3 Screens

From plan Phase 12b "UI":

**Tracking:**
- the **Hub → Detail** structure: typed columns, keyboard navigation, a settings slide-over with the "counts as an assessment" switch;
- recents.

**Lesson planner:**
- **Planned** (coming up / taught, by class) and **My library** (each lesson with "taught N times · last · next");
- plan a class and date from scratch, or reuse from the library;
- notes for the group, and a post-lesson reflection;
- "also planned for" history; fork a separate copy; optional session pinning;
- a **Share with the class** switch (#60).

**Pupil session view:** it now shows the shared lesson summary.

---

## 4. Sequencing notes

- **Lesson materials:** these attach through `resource_links` in Phase 12c, never `file_links`. The plan's test "a pupil reads a lesson's student-visible files only when it's planned for their class" therefore runs in **Phase 12c**.
- **Reflections** can be written only once the date has passed.

---

## 5. Out of scope

The Materials library and the attach panel (Phase 12c), groups (deferred), and any pupil access to trackers (never).

---

## 6. Work order and tests

**Work order:**
1. migrations with RLS;
2. triggers;
3. the RPC;
4. the view;
5. typegen;
6. seeds: a tracker with every column kind including a counted score column, a lesson planned for two classes, a shared and an unshared plan;
7. tests;
8. UI.

**pgTAP:**
- isolation for all five tables;
- a teacher sees only their own classes' trackers;
- **a pupil has no access to any tracker row**, even when the column counts as an assessment;
- a pupil reads a planned lesson's summary only when it's shared with their class, and never its notes or reflection.

**Vitest:**
- typed-column validation: a score respects its max, a checkbox is boolean, a grade is a label of its scale, a select is one of its options;
- the UNIQUE (column, student) upsert;
- a counted score column's cells appear as results;
- editing a lesson changes every delivery;
- `fork_lesson` repoints only its own delivery;
- a lesson that's still planned can't be deleted;
- UNIQUE (class, date);
- a reflection is refused before the date.

**Playwright:**
- a teacher builds a tracker with score, grade, select and checkbox columns and fills it with the keyboard;
- a lesson written once is planned for two classes and edited in one place.

---

## 7. Definition of done

**The plan's exit:**
- A teacher builds a tracker with score, grade, select and check columns, and fills cells with keyboard navigation.
- A student account can't read any tracker row.
- A lesson written once is planned for two classes and edited in one place.
- Planned lessons persist across sessions.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-12B-INVENTORY.md` written.

---

## 8. Report

Follow CLAUDE.md §3.9. The Decisions block covers the keyboard-navigation model, and what happens to results when a counted column is unflagged.
