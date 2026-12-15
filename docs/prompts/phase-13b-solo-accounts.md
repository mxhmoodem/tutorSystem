# Phase 13b — Solo tutor accounts

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 13b) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. It depends on Phase 13 (capabilities) and every domain it reuses.

A private tutor runs their whole book on the **same data model** as a centre (#24):
- one implicit centre;
- the tutor is owner, centre admin, teacher and DSL lead;
- **every table and policy is reused, with no new tables;**
- **surfaces appear and disappear by plan capability alone** (#25).

---

## 1. Read first

1. **`CLAUDE.md`**: §4, §8, §16 (safeguarding is never plan-gated).
2. **The plan:** **Phase 13b**, including its seeds and behaviour; decisions #24, #25, #37 (solo plans live in the one catalogue).
3. **The reference:**
   - Conventions: *Solo tutor accounts reuse the centre model*;
   - `accounts.kind`, `centres.is_implicit`, `plans.audience`, `plans.limits`, `plans.capabilities`;
   - the solo note at the end of §9 (the concern log is private to the tutor);
   - `grant_unlock` (a self-reopen needs a note);
   - `provision_account`.
4. **Behavioural spec** (`../tutorSystem/`):
   - `Solo.jsx` (shell and pages);
   - `soloData.jsx` (state and derived model);
   - `soloCapabilities.jsx`, the only file that knows the tier ids;
   - `mocks/solo.mock.jsx`;
   - **`docs/SOLO-DEMO-INVENTORY.md`.**

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–13 are complete:
- capabilities and limits are enforced;
- the Pricing page and `POST /v1/billing/pause` exist;
- `provision_account` already handles `kind = 'solo'` from Phase 1;
- the solo register defaults exist from Phase 4.

---

## 3. Scope

### 3.1 Seeds

The three solo plans, as ordinary `plans` rows with `audience = 'solo'`:

| Plan | Students | Invoices | Storage | Capabilities |
|---|---|---|---|---|
| `solo_free` | 3 | 3 / month | 250 MB | core only |
| `solo_core` | 25 | unlimited | 2 GB | group lessons, lesson planner, tracking, homework, reports |
| `solo_pro` | 60 | unlimited | 10 GB | adds homework bank, report rules, at-risk flags, payment reminders, VAT, analytics exports, waiting list |

**The solo surfaces read the live catalogue, never a copy.** Tier ids appear nowhere in code; only capability keys do.

### 3.2 Behaviour (verify, and complete what's missing)

- `provision_account` for `kind = 'solo'` creates:
  - the implicit centre;
  - all memberships, with `dsl_role = 'lead'`;
  - `centre_register_settings.backfill_hours = 168` and `pre_open_minutes = 10`.
- One-to-one lessons record `delivered_minutes`. Monthly invoices are generated from delivered time × hourly rate.
- **The tutor self-reopens a lapsed register with a mandatory reason.** It's time-boxed and one-shot, like any unlock.
- **Summer pause** through `POST /v1/billing/pause`.
- **The concern log is private to the tutor,** with escalation contacts.
- **Safeguarding, guardian and health records are available on every tier,** including `solo_free`.

### 3.3 Screens

From plan Phase 13b "UI":
- the **solo shell:** no role strip, no centre chrome;
- the dashboard with "worth a look" signals, from `v_student_risk` and the other views;
- students; lessons (one-to-one and groups); the timetable;
- registers, with reopen-with-reason;
- invoices and earnings;
- the safeguarding concern log;
- **plan & billing:** monthly or yearly, summer pause, meters;
- **capability-driven nav and upsell cards.**

---

## 4. Out of scope

- New tables (none).
- Any solo-only fork of a centre feature. Reuse the feature folders with a solo shell.
- Offering a centre plan to a solo account (refused).

---

## 5. Work order and tests

**Work order:**
1. seeds and any `provision_account` completion;
2. typegen if anything changed;
3. tests;
4. the solo shell and pages, reusing feature components.

**Vitest and pgTAP:**
- **solo provisioning creates exactly one implicit centre and the four role rows;**
- every capability key hides its surface when off;
- every limit refuses in the write path;
- a self-unlock without a note is refused;
- a solo account can't add a second centre or be offered a centre plan;
- **safeguarding surfaces are present on `solo_free`.**

**Playwright:** the plan's exit journey below.

---

## 6. Definition of done

**The plan's exit:** a tutor signs up as solo, adds students up to the tier cap, takes one-to-one and group registers, generates a month's invoices from delivered time, logs a concern, and moves between tiers, with surfaces appearing and disappearing by capability alone.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-13B-INVENTORY.md` written.

---

## 7. Report

Follow CLAUDE.md §3.9. The Decisions block covers how the shell picks solo against centre chrome, and the "worth a look" signals' sources.
