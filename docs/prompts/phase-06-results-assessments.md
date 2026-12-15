# Phase 6 — Results + assessments

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 6) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. This phase defines **what a score is** (#50): two series, never blended. **Attainment** comes from assessment results; **homework** from marked work. No score is stored on a pupil, and at-risk has one definition.

---

## 1. Read first

1. **`CLAUDE.md`**: §4 (derive, don't store), §8 (the UI computes no metric), §9, §16 (AADC: rank and class average).
2. **The plan:**
   - **Phase 6**;
   - decisions #28 (stored predicted and target grades), #29 and #59 (rank and class-average flags), #33, #43 (attendance isn't a safeguarding signal), #49 (one Progress tab; analytics is a lens), #50, #54 (pupil grade display);
   - these divergence rows: *Student at-risk*, *Roster metrics*, *Assessment results*, *Grade taxonomies*, *Predicted and target grades*, *Report predicted grade*.
3. **The reference:**
   - Part I §3 Grades & assessment: `assessments`, `results` (`grade_band_id` on record), `student_targets`, `centre_risk_settings`, and the note *What a pupil's "score" is*;
   - `centre_settings.grading_defaults.pupil_display`; `privacy_flag()`;
   - Part II: the *Results (Phase 6)* views and the matrix rows;
   - Part III: `record_result`, `publish_results`, `set_student_target` (audited).
4. **Behavioural spec** (`../tutorSystem/`):
   - `assessments.jsx`, `teacherGrades.jsx`, `teacherMetrics.jsx`, `studentData.jsx`;
   - `centreMetrics.jsx`: `AT_RISK_THRESHOLDS`, the defaults for `centre_risk_settings`;
   - the Progress pages and the class Progress tab in `TeacherPages.jsx`; the student profile in `AdminPages.jsx`.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–5 are complete: grade scales and bands, classes, enrolments, and attendance from registers.

---

## 3. Scope

### 3.1 Tables (4)

| Table | Notes |
|---|---|
| `assessments` | |
| `results` | Records its `grade_band_id`. A blank mark isn't a zero |
| `student_targets` | One row per pupil per subject, with `grade_scale_id` |
| `centre_risk_settings` | Defaults 75 / 50 / 55. Extend `provision_account` / `create_centre`, and backfill existing centres |

### 3.2 RPCs (3)

| RPC | Notes |
|---|---|
| `record_result` | |
| `publish_results` | |
| `set_student_target` | Upsert; audited |

### 3.3 Views (5)

| View | Notes |
|---|---|
| `v_results_summary` | A pupil reads the mean only under `show_class_average_to_students`, which defaults off |
| `v_class_performance` | |
| `v_student_progress` | "On track" against `target_grade` |
| `v_student_scores` | Attainment and homework, never combined |
| `v_student_risk` | The one at-risk definition, against `centre_risk_settings`, whoever is looking |

### 3.4 Screens

From plan Phase 6 "UI":
- **the class Progress tab** (#49): attainment trend, homework submission, the pupils table (attainment · latest · trend · homework · indicative grade), and the grade spread on the class's scale. It holds the **Assessments** panel: create, enter marks, publish and unpublish;
- **the teacher's top-level Progress:** all classes or one; attainment, homework, who's slipping;
- **a pupil's published results** through the centre's **pupil grade display** (percentage, indicative grade, or both; #54), set in Settings → Centre;
- **the predicted/target grade editor** on the class Progress tab, with the indicative grade beside it as a guide (#28);
- **student profile analytics** from results;
- **the at-risk thresholds editor** in Settings → Centre.

**Dashboard cards:** at-risk pupils (admin and teacher, one definition) and the student's progress summary.

---

## 4. Sequencing notes

- **Charts are an open ruling** in the plan (Recharts, visx or both, behind `packages/ui` wrappers). This phase draws the first trend charts. **If the ruling is still open, stop before building any chart and ask.** Build everything else.
- **The homework series** in `v_student_scores` is null until Phase 8 brings marked submissions. Show "no homework yet", never 0%.
- **Tracker score columns** that count as assessments arrive in Phase 12b. **Reports** snapshot the predicted grade in Phase 8b.

---

## 5. Out of scope

Homework (Phase 8), reports (8b), trackers (12b), and analytics exports (Phase 12).

---

## 6. Work order and tests

**Work order:**
1. migrations with RLS;
2. the settings-row extension and backfill;
3. RPCs;
4. views;
5. typegen;
6. seeds: published and unpublished assessments, a pupil with no results, an at-risk pupil, targets;
7. tests;
8. UI.

**pgTAP:**
- isolation for all four tables;
- **teacher scope:** another teacher's pupils' results are invisible. This is the Phase 1 test that was waiting for this table;
- a student sees results only once published;
- a pupil reads no class mean while the flag is off;
- `set_student_target` writes its audit row.

**Vitest:**
- `set_student_target` upserts one row per pupil per subject;
- the same at-risk result for a student, whatever the viewer's role, and changing a threshold re-derives the list;
- a pupil with no results has **null** attainment (never 0) and isn't flagged on attainment;
- attainment and homework are never combined into one figure;
- a blank mark is not a zero.

**Playwright:** a teacher enters and publishes results, and the pupil sees them only after publishing, in the centre's display format.

---

## 7. Definition of done

**The plan's exit:**
- A teacher enters results, and students see them only after publishing.
- Predicted and target grades show on the student profile and progress views from stored rows.
- No screen shows a score that isn't derived from results or marked homework.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-6-INVENTORY.md` written.

---

## 8. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- the trend window and direction-of-travel rule;
- how indicative grades are bucketed;
- the charts ruling, if it was still open.
