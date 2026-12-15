# Phase 8b — Student Reports & Teacher Feedback ⟶ Milestone M1

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 8b) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, the **flagship**, and **Milestone M1 (pilot-ready).**
- **Written reports are human-authored.** This is the successor to the deleted AI-feedback feature, so there's no AI anywhere.
- **Due-ness is derived, never stored.**
- **The lifecycle runs one way:** `draft → published → archived`.

**It runs in two parts: 8bA database, logic and endpoints; 8bB web and M1 readiness.** Stop and report at the end of 8bA.

---

## 1. Read first

1. **`CLAUDE.md`**: §8 (DOMPurify, Tiptap), §9, §10, §12, §17 (PostHog).
2. **The plan:**
   - **Phase 8b**, including its M1 exit criteria;
   - decisions #11 (PostHog), #26 (lifecycle), #27 (six permissions via `report_perm()`), #28 (the predicted-grade snapshot), #41 (Reports vs Analytics), #51 (report worklists), #56 (Up next), #77 (Tiptap);
   - these divergence rows: *Report rules*, *Report predicted grade*, *Report lifecycle*, *Grade taxonomies* (ratings stay separate from grades).
3. **The reference:**
   - Part I §6 Student reports & teacher feedback: every table, and the notes on the rule cascade, standards, permissions, templates, ratings and acknowledgement;
   - tags of kind `report` (§2);
   - Part II: `report_perm()`, `v_reports_due`, and the matrix rows;
   - Part III: *Student reports* endpoints, and `publish_report`, `archive_report`, `acknowledge_report`.
4. **The runbook:** C5 (PostHog: EU cloud, staff roles only).
5. **Behavioural spec** (`../tutorSystem/`):
   - `Reports.jsx`, `mocks/reports.mock.jsx`;
   - `INVENTORY.md` §4 *Reports*;
   - the upcoming-reports card and worklists.
   - Where the prototype uses uppercase enums, label-matched tags, or a reversible lifecycle, follow the reference instead.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–8 are complete:
- tags and taggables;
- `student_targets`;
- the files pipeline and outbox;
- the homework-driven Up next.

---

## 3. Scope

### 3.1 Tables (8) and helper

| Table | Notes |
|---|---|
| `report_rules` | `centre_default` target; `requirement` `required \| optional \| off`; `brief` |
| `report_templates` | `shared`; locking |
| `rating_scales`, `rating_levels` | Seed the 4-tier effort/engagement scale through these tables, **not** as an enum |
| `centre_report_settings` | Publish standards, the six permissions, PDF branding, notification toggles. Extend `provision_account` / `create_centre`, and backfill |
| `reports` | Status `draft \| published \| archived`; `signature`; the `predicted_grade` snapshot; `report_type`; folder; acknowledgement; `pdf_file_id` |
| `report_folders` | |
| `report_user_state` | Per-user pinning |

**Helper:** `report_perm()`, in the `private` schema.

### 3.2 RPCs (3)

| RPC | Notes |
|---|---|
| `publish_report` | Audited. Enforces the centre standards server-side (comment length, signature, required sections). Snapshots `predicted_grade` from `student_targets`. Locks the content, renders the PDF, and queues the guardian email |
| `archive_report` | Audited. `published → archived` only |
| `acknowledge_report` | Idempotent |

### 3.3 View (1)

**`v_reports_due`.**
- Resolve the cascade **student > class > tag > centre default**, then break ties on priority.
- Then apply `required` × frequency × existing reports.
- `optional` and `off` never queue.

### 3.4 Endpoints (2)

- `POST /v1/student-reports/:id/pdf`: renders and stores through the files pipeline (category `reports`, archive retention).
- `POST /v1/student-reports/:id/send`: through the outbox, with the PDF attached, to the pupil's guardians.

### 3.5 Email

Three templates:
- report published: to guardians, with the PDF attached;
- report due, and report overdue: reminders gated by `centre_report_settings`.

### 3.6 Screens

From plan Phase 8b "UI":

**Admin:**
- **Reports:** the governance figures and every report, with Settings. Exports belong to Analytics in Phase 12 (#41);
- the template builder as a route with breadcrumbs, not a full-page takeover; the template editor with locking;
- the report rules manager: the centre default plus overrides;
- settings for the ratings taxonomy, standards, permissions, branding and notifications.

**Teacher and admin:**
- **Due this week** and **Overdue** as rail worklists, showing pupil · class · report owed · days over. Counts sit on the rail, not in stat cards (#51). The admin keeps its upcoming card;
- **the report writer**, with a live standards gate and **Tiptap** for comments: bold, italic, bullet list and link (#77). HTML is sanitised on the server and with DOMPurify at every render;
- **bulk "Generate":** open a draft for every pupil a rule has queued;
- folders, report tags and pinning; the history drawer; PDF export.

**Pupil:**
- the published-report view, with acknowledgement;
- unread reports join the ranked **Up next** (#56).

---

## 4. M1 readiness (Part 8bB)

The plan's M1 exit also needs:
- **PostHog:** EU cloud.
  - It initialises only when `activeRole` is `centre_admin` or `teacher`.
  - It doesn't load until cookie consent is given, which defaults to off.
  - No autocapture, no session recording, and **zero student events** (CLAUDE.md §17). Event names follow `domain:action`.
- **The daily operations loop,** end to end: class → register → timesheet → invoice → payment.
- **Self-onboarding** through signup.

Add a Playwright journey that walks the loop.

---

## 5. Sequencing notes

- **Report charts in the governance figures:** if the plan's charts ruling is still open, stop before any chart and ask.
- **Report tags** use Phase 3's `tags` of kind `report`. They're never matched by label.

---

## 6. Part 8bA — Database, logic and endpoints

**Work order:**
1. migrations with RLS;
2. `report_perm()`;
3. the settings extension and backfill;
4. RPCs;
5. the view;
6. typegen;
7. seeds: rules at every cascade level, a locked template, the 4-tier scale, draft, published and archived reports, an overdue report;
8. endpoints;
9. tests.

**pgTAP:**
- isolation for all eight tables;
- **each of the six permissions flips the matching policy,** including the `perm_view_others` read;
- a student sees `published` reports only, never `draft` or `archived`;
- every report mutation writes its audit row.

**Vitest:**
- **cascade resolution:** each level overrides the next, priority breaks ties, and `off` and `optional` never queue;
- **the due engine:** every frequency × existing-report combination;
- **publishing is refused** below the comment length, without a signature, or with an empty required section;
- ratings resolve through the scale tables;
- **a published report keeps its predicted grade after the target row changes;**
- endpoint cases.

**Checkpoint 8bA:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 8bB — Web and M1

- **Screens** (§3.6) through `features/reports/`, with containers and views; the M1 items in §4.
- **Playwright:**
  - a rule creates due entries;
  - a teacher writes and publishes a report that meets the centre's standards;
  - the guardian's email lands in the mail catcher with the PDF;
  - the M1 operations loop.

---

## 8. Definition of done

**The plan's M1 exit criteria:**
- A centre admin can self-onboard through signup.
- The daily operations loop works.
- Homework is set, submitted, auto-marked, teacher-marked and released.
- A report rule creates due entries; a teacher writes and publishes a report that meets centre standards; the guardian receives the PDF.
- PostHog is initialised: EU cloud, staff roles only, students never tracked.
- One friendly centre runs as the pilot. That's founder-led, so report its readiness.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-8B-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the due-engine period boundaries;
- PDF branding;
- the PostHog consent mechanism;
- the charts ruling, if it was still open.
