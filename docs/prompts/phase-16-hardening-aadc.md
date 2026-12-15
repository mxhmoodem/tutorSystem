# Phase 16 — Hardening + AADC review ⟶ Milestone M4

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 16) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** horizontal hardening, **Milestone M4 (production hardened).** No new product features. Every item below produces **evidence**: a check that passes, a measurement, or a written record. Collect the evidence in `docs/PHASE-16-INVENTORY.md`.

---

## 1. Read first

1. **`CLAUDE.md`**, all of it. This phase verifies the whole file.
2. **The plan:** **Phase 16** and its M4 exit criteria; decisions #11, #29, #59, #61, #79, #80.
3. **The reference:**
   - Part II: the per-table policy matrix, and **every** `v_*` view;
   - the retention notes per category (§10 files, §11 platform tables, `auth_attempts`).
4. **Every `docs/PHASE-<N>-INVENTORY.md`** in this repo. Each one's *Known gaps* and every deferred security control (CLAUDE.md §3.10) is in scope here.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–15 are complete. Then list every deferred control and known gap from the phase inventories. That list is a work package of its own.

---

## 3. Work packages

### 3.1 AADC formal review

Record the review against concrete fields:
- the student-role surface audit;
- the homework countdown defaults off;
- **rank exposure:** `show_rank_to_students` defaults off and never shows to under-13s;
- **class-average exposure:** `show_class_average_to_students` defaults off;
- the under-13 notification defaults;
- **student sign-in:** under-13s are PIN-only.

**Accessibility controls and study reminders are deliberately not built** (#61). Record the deferral and its settled design:
- a dyslexia-friendly font first;
- text size through relative units and browser zoom;
- study reminders off by default, with no streaks and never for under-13s.

Then confirm the app scales under browser zoom.

### 3.2 Analytics and errors

- **PostHog audit:** prove there are **zero** student-role events.
- **Sentry:** formalise the alert rules, source-map upload and release tagging.

### 3.3 Retention

Build the `pg_cron` retention and anonymisation sweeps for the GDPR data lifecycle:
- every category's retention, including `auth_attempts`;
- safeguarding records are tombstoned, never swept.

### 3.4 Performance

- Review the query plan of **every** `v_*` view, against a synthetic volume dataset (a script, never real data). Add indexes where needed.
- Target: every `v_*` view under **100 ms** at realistic volumes.
- Load-test staging with representative data volumes. The tool is a new dependency: justify it.

### 3.5 Security

- **The RLS audit against the reference matrix,** mechanised. A test or script fails if any table:
  - lacks RLS;
  - has a permissive `for all` policy;
  - grants a role an operation the matrix doesn't;
  - lacks `writes_allowed()` on a tenant write.
- **Tune** the lockout thresholds and rate limits (`rate_limit_counters`).
- **Audit webhook signature verification:** raw body, timestamp, idempotency.
- **Review grants** per table and per column (CLAUDE.md §9).

### 3.6 Accessibility

A pass over every surface: contrast, keyboard navigation, focus management, reduced motion. Use axe through the Storybook tests and Playwright page checks.

### 3.7 Deferred controls

Close every security control and known gap that earlier phases deferred, or record why it stays open.

---

## 4. Out of scope

- New features.
- The accessibility and study-reminder features themselves (#61: deferred, with their design recorded).
- Visual regression testing (#80: later, once the design settles).

---

## 5. Definition of done

**The plan's M4 exit:**
- The AADC review is complete.
- There are no student-role analytics events.
- Every `v_*` view runs under 100 ms at realistic volumes.
- The accessibility floor is met.

**Plus the plan's Definition of done** (every check green), and `docs/PHASE-16-INVENTORY.md`, holding the evidence for every work package.

---

## 6. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- the volume dataset;
- the load-test tool and figures;
- every threshold changed;
- every deferred item, and its outcome.
