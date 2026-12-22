# Phase 4 — Register + timesheets (keystone)

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 4) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, the **derive-don't-store keystone**. Taking a register is the one act that confirms a session and derives the teaching timesheet. Register states are derived at read time, and nothing here stores a metric or a state.

**It runs in two parts: 4A database and logic, 4B web.** Stop and report at the end of 4A.

---

## 1. Read first

1. **`CLAUDE.md`**: §4 (derive, don't store), §9, §10, §12, §19.
2. **The plan:**
   - **Phase 4**, including the *Register lock/unlock model* and the *Timesheet model*;
   - decisions #24 (solo defaults), #33 (typed settings rows), #45 (hero), #52 (anchored periods), #67;
   - these divergence rows: *Register backfill default*, *Register unlocks*, *Staff employment*, *Staff rating*, *Keys and data shapes*, *Timesheet decisions*, *Register enforcement*.
3. **The reference:**
   - `centre_register_settings` and the `sessions` register columns (§2);
   - Part I §4 Staff & pay: `staff_details`, `staff_rates`, `staff_leave`, `timesheet_entries` (types, statuses, `exported_amount`), `timesheet_adjustments`, `centre_timesheet_policy`, `register_unlocks`, `attendance_amendments`, and the pay-eligibility rules;
   - Part II: **`v_session_state`** (the six states, window edges, unlock and amend rules), the *Register and pay (Phase 4)* views, and the matrix rows;
   - Part III: the RPC rows named in §3.2.
4. **Behavioural spec** (`../tutorSystem/`):
   - `attendance.jsx`, `AttendanceAdmin.jsx`, `Timesheets.jsx`;
   - `TeacherPages.jsx` (`TeacherAttendancePage`), `TeacherDashboard.jsx` (hero), `Settings.jsx` (register and pay settings);
   - `mocks/attendance.mock.jsx`, `mocks/timesheets.mock.jsx`;
   - `INVENTORY.md` §4 *Attendance & Register* and *Staff & Timesheets*.
   - Staff attendance is **derived from registers**, never kept as a separate staff register.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–3 are complete:
- sessions are generated up to each schedule's `effective_to`, skipping centre closures;
- `attendance_records` exists with its policies, but nothing writes to it yet;
- the teacher hero's "on leave" and "register overdue" states are wired but empty.

---

## 3. Scope

### 3.1 Tables (9)

| Group | Tables |
|---|---|
| Settings | `centre_register_settings`, `centre_timesheet_policy` |
| Staff | `staff_details` (with `pay_type`, `contracted_hours`), `staff_rates` (effective-dated), `staff_leave` |
| Register | `register_unlocks`, `attendance_amendments` |
| Timesheets | `timesheet_entries`, `timesheet_adjustments` |

- **Settings rows:** extend `provision_account` and `create_centre` to create each centre's `centre_register_settings` and `centre_timesheet_policy`. Backfill existing centres in this migration.
  - Solo accounts get `backfill_hours = 168` and `pre_open_minutes = 10`.
- **Staff rows:** decide how `staff_details` rows come to exist for current staff and for future invitations. Record it in Decisions; the reference names columns, not the creation path.
- **Staff self-reads:** a staff member reads their own row only through `v_my_staff_record`, which omits `notes` and `ni_number_ref`.

### 3.2 RPCs (10)

| RPC | Notes |
|---|---|
| `submit_register` | **The keystone.** Writes attendance rows and confirms the session (`register_late`, `register_note`, `register_by_admin`, `delivered_by`, `delivered_minutes`). Derives the `teaching` timesheet entry for the delivering adult. Consumes any active unlock. All in one transaction; refuses a late submission without a note when required. Audited |
| `log_timesheet_entry` | Manual, non-teaching work. `teaching` is rejected; `other` is never paid |
| `approve_timesheet` | Audited. Stamps `decided_by` / `decided_at`. A rejection carries `decided_reason` |
| `adjust_timesheet` | Audited |
| `amend_attendance` | Audited. Only within `amendment_hours`; writes `attendance_amendments` with its required reason |
| `grant_unlock` / `revoke_unlock` | Audited. A grant is one-shot and auto-expiring, and its row is kept. A solo tutor's self-reopen needs a note |
| `set_staff_rate` | Audited |
| `update_my_staff_profile` | Own contact fields only |
| `export_timesheets` | Audited. The only path to `exported`. Snapshots `exported_amount` from `v_timesheet_pay`, and returns CSV rows escaped against formula injection |

### 3.3 Views (6)

`v_session_state`, `v_session_delivery`, `v_timesheet_summary`, `v_timesheet_pay`, `v_timesheet_periods` (anchored, #52), `v_my_staff_record`. `v_attendance_summary` (Phase 3) starts returning data.

### 3.4 Screens

From plan Phase 4 "UI":

**Teacher:**
- **Attendance:** a time-scoped view over the derived session states;
- the **register drawer:** take or re-take a register, with late reason, delivered-by and time delivered;
- **timesheet:** deadline banner, late and locked states.

**Admin:**
- **centre-wide attendance oversight:** a "needs a register" list, admin backfill, the unlock chooser (2h / 4h / end of day / 24h / 48h);
- register settings;
- **timesheet review and export:** a CSV through `export_timesheets`, plus a print view. It shows the submission-policy strip (cadence, period-1 start, deadline, lock) and a "not yet submitted" list;
- pay-policy settings.

**Everyone:** staff attendance derived from registers.

**Dashboard cards:**
- "needs a register" (admin and teacher). On the teacher hero, the **register overdue** state now works;
- hours logged this period (teacher);
- attendance rate (admin);
- the hero's **on leave** state from `staff_leave`.

---

## 4. Sequencing notes

- `staff_leave` prefills cover windows, and keeps a session inside leave out of the missed-register queue. Show both.
- **Invoices read `delivered_minutes` from Phase 7.** Record it correctly now; nothing bills from it yet.

---

## 5. Out of scope

- Payroll payment: the platform is ledger-only and has no `paid` status.
- Invoicing (Phase 7).
- Charts: an open ruling.

---

## 6. Part 4A — Database and logic

Work through these in order:
1. migrations with RLS;
2. the settings-row extension and backfill;
3. RPCs;
4. views;
5. typegen;
6. seeds: registers in every derived state, including a lapsed one with an active unlock, a late backfill, an amendment, timesheets in every status, a salaried, an hourly and a mixed teacher, and a leave booking;
7. tests.

**pgTAP:**
- isolation for all nine tables, including **cross-tenant denial on `register_unlocks` and `attendance_amendments`**;
- a manual `teaching` entry is refused;
- a teacher's write into a locked period is refused;
- staff read themselves only through `v_my_staff_record`;
- every audited RPC asserts its `audit_log` row.

**Vitest:**
- **the keystone:** one `submit_register` call writes the correct attendance rows **and** the timesheet entry for `delivered_by`;
- **backfill:**
  - the session derives `awaiting` until the backfill ends;
  - a submission in that window is flagged late, and refused without a note when one is required;
  - the session lapses afterwards;
  - changing the settings row re-derives the state;
- **unlocks:** a grant makes a lapsed session derive `awaiting`; submitting consumes the grant and re-locks; expiry re-lapses; rows are never deleted;
- **pay eligibility:** every pay type × cover or extra × category toggle;
- **the amendment window;**
- **anchored periods:** the same period for any viewing date; monthly anchors on the 29th–31st clamp to the 28th; the deadline and the lock derive correctly;
- **`export_timesheets`:** moves only approved entries, snapshots the amount, and a later rate change leaves the snapshot alone.

**Checkpoint 4A:** `supabase db reset`, `supabase test db` and `npm run test` all green. Report, then stop.

---

## 7. Part 4B — Web

- **Screens** (§3.4) as thin routes over `features/attendance/` and `features/timesheets/`, with containers and views, and the loading, empty and error states.
- **Every displayed figure comes from a view.** The UI computes no rate, total or state.
- **Playwright:**
  - a teacher takes a register and sees the derived timesheet line;
  - an admin unlocks a lapsed register, the teacher submits, and it re-locks;
  - an admin exports a period.

---

## 8. Definition of done

**The plan's exit:**
- A teacher submits a register, and the timesheet entry appears, derived.
- A lapsed register locks. An admin unlock reopens it for the teacher, and it re-locks on submit.
- Amendments are audited, and the audit rows exist.
- No metric or session state is stored separately.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green with A vs B cases for every new table;
- audit assertions for every audited RPC;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works against real data;
- seeds updated;
- `docs/PHASE-4-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers how `staff_details` rows are created, and how period boundaries handle timezone edges (`Europe/London`).
