# Phase 14 — Superadmin + privacy ⟶ Milestone M3

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 14) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice, **Milestone M3 (platform complete).** The owner console and the privacy backbone.
- **A superadmin reads no tenant data** except inside a time-boxed support session that the tenant can see. Even then, safeguarding, health, messages and the other never-admit tables stay invisible.
- **Erasure anonymises, never deletes.** Safeguarding records survive it.
- **A subject access export contains the subject's own data only.**

**It runs in two parts: 14A database, endpoints and jobs; 14B the console.** Stop and report at the end of 14A.

---

## 1. Read first

1. **`CLAUDE.md`**: §9 (support sessions, `is_superadmin()` needs AAL2), §10, §16, §17 (SAR scope, retention, alerts).
2. **The plan:**
   - **Phase 14**, including its M3 exit criteria;
   - decisions #30 (support by email; sessions reference the thread), #32 (flags and switches), #34 (the owner reaches account admins only; no bulk messaging), #35 (maintenance vs read-only), #36 (private status page), #62 (pupil data requests), #66, #71;
   - these divergence rows: *Platform switches*, *Audit*, *Audit trail*, *Parent role* (there are no parent users or metrics in the console), *Seat add-ons*, *Pupil data requests*.
3. **The reference:**
   - Part I §11: `jobs`, `support_sessions` (≤ 60 minutes, `support_ref`, tenant-visible), `audit_log` (`actor_role`, `ip`, `support_session_id`), `platform_settings`, `data_requests`, `account_lockouts`, and the owner-alert notes;
   - Part II: `is_superadmin()` and the **never-admit list**, `in_support_session()`, `v_suspicious_activity`, `v_platform_status`, and the matrix rows;
   - Part III: the *Auth & onboarding* admin endpoints, *Privacy*, *Ops* (`GET /v1/admin/system-health`), `GET /v1/jobs/:id`, and the *Superadmin* RPC table.
4. **Behavioural spec** (`../tutorSystem/`):
   - `SuperAdmin.jsx`: every console page, and the stat-band language;
   - `Storage.jsx` (`StorageOwnerPanel`);
   - the pupil's data request in `StudentDashboard.jsx`;
   - `mocks/superAdmin.mock.jsx`;
   - `INVENTORY.md` §2 *Superadmin*.
   - The status-page preview in `PublicPages.jsx` is **not built** in the product: the external uptime monitor hosts the real page.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–13b are complete:
- `support_sessions` exists (empty) and `in_support_session()` sits in every policy;
- `data_requests` exists (Phase 12);
- the minimal superadmin route holds platform announcements and the Pricing page;
- `notifications` and the bell exist.

---

## 3. Scope

### 3.1 Table (1) and surfaced columns

- **`jobs`:** the one generic async-job table. The SAR and erasure exports are its first callers; Phase 15 adds the import kinds.
- **`support_sessions`:** created in Phase 1. Its time-box, the tenant-visible banner, and the console that opens one land here.
- **`audit_log`'s** `actor_role`, `ip` and `support_session_id` are surfaced in the platform audit log.

### 3.2 RPCs (10)

All audited.

| RPC | Notes |
|---|---|
| `provision_account` | It shipped in Phase 1; the console UI for it ships here |
| `set_account_plan` | Writes `subscriptions`. `accounts` carries no plan mirror. Refuses an audience mismatch |
| `update_platform_settings` | Maintenance (with notice and expected end), read-only (with scope and notice), signups, status page, defaults |
| `start_support_session`, `end_support_session` | ≤ 60 minutes; needs a support reference **and** a reason; tenant-visible |
| `clear_lockout`, `block_identifier` | |
| `update_data_request` | An extension needs a reason |
| `request_my_data` | A pupil aged 13 or over; `kind = 'sar'`, `due_at` one month out. Returns the open request rather than filing a second. Refused for an under-13 |

### 3.3 Endpoints (7)

| Endpoint | Notes |
|---|---|
| `POST /v1/admin/accounts` | |
| `POST /v1/admin/accounts/:id/suspend` | A suspended account is **read-only** through `writes_allowed()`. Safeguarding writes are never frozen |
| `POST /v1/admin/accounts/:id/restore` | |
| `GET /v1/admin/system-health` | Counts the console can't read itself: `jobs` by status, the outbox backlog and failures, webhook failures, Resend delivery and bounce rates, the last cron runs, the latest reconciliation. Each figure names its source |
| `POST /v1/privacy/erasure` | **Anonymise-not-delete.** Tombstones the profile and preserves safeguarding records. **No cascade may delete a record that must survive:** check every foreign key from `profiles` |
| `POST /v1/privacy/sar-export` | A job that bundles **the subject's own data only:** no staff `notes`, no other person's data, nothing that identifies a third party (sibling invoice lines are excluded). Stored in the `exports` category, swept after 30 days |
| `GET /v1/jobs/:id` | Polls any async job |

### 3.4 Owner alerts, email and support

- **Owner alerts:** `notifications` rows for the superadmin, written by triggers and jobs from `billing_events`, `data_requests`, trial ends, and seat or storage fill. Each is also emailed, plus a weekly digest. **Each source row fires once.**
- **Email templates:** import job finished (used from Phase 15), SAR export ready, support session started (to the account owner), owner alert, the weekly owner digest.
- **Support is by email** (#30). There's no ticket system and **no bulk-message tool** (#34): the owner reaches account admins through a platform announcement (Phase 5).

### 3.5 The console (Part 14B)

From plan Phase 14 "UI", in the owner console (`NAV_CONFIG.superadmin`). It absorbs the Phase 5 and Phase 13 routes.
- **Dashboard,** with a range-scoped board-pack export.
- **Centres and accounts,** with clickable rows, a detail popover, and a secondary "New account" for hand-provisioned deals.
- **The users directory.**
- **Revenue and failed payments,** from `billing_events`.
- **Engagement:** feature adoption per account.
- **System Health,** with each figure naming its source.
- **Storage:** cost against MRR, 30-day growth, the reconciliation gap.
- **Support sessions:** the session log and "Open session".
- **Platform controls:**
  - maintenance and read-only: switching **on** needs a confirmation, **off** is one click, and the Overview shows "Exit maintenance" only while maintenance is on;
  - signups, the status-page switch, and feature flags as list, toggle and accounts.
- **The security page:** suspicious activity, clear, block.
- **The DSAR queue,** with deadlines.
- **The platform audit log:** platform rows only, unless inside a session.
- **Owner alerts** in the bell.
- **The impersonation banner,** shown to the superadmin **and** to the tenant's admins for the whole session.

**Tenant side:**
- the pupil's **Request a copy of my data** in Settings, with its status (#62);
- the centre admin's notification about it.

---

## 4. Sequencing notes

- **Engagement figures:** the reference names no source for per-account feature adoption. Derive them from existing data (for example, the most recent activity per domain), and say so in a `// Ref:` comment. Never read PostHog for tenant analytics. If the derivation needs a view the reference doesn't have, **stop and propose it**.
- **Revenue and board-pack charts:** if the plan's charts ruling is still open, stop before any chart and ask.

---

## 5. Out of scope

- A public status page (#36: private).
- Bulk messaging (#34: none).
- Superadmin access to tenant data outside a session (never).
- Bulk imports (Phase 15).

---

## 6. Part 14A — Database, endpoints and jobs

**Work order:**
1. migrations: `jobs` with RLS;
2. support-session enforcement;
3. RPCs;
4. typegen;
5. seeds: an open support session, a DSAR near its deadline, a suspended account, a lockout, owner alerts;
6. endpoints;
7. the job runner in the worker;
8. owner-alert triggers and jobs;
9. tests.

**pgTAP:**
- isolation for `jobs`;
- **a superadmin can't read centre data outside a support session;**
- **inside one, the never-admit tables stay invisible;**
- a support session expires;
- every action inside a session carries `support_session_id`;
- the audit log shows platform rows only to the superadmin.

**Vitest:**
- **erasure** anonymises the profile and preserves safeguarding records;
- **the SAR bundle** is complete, and contains no third-party data;
- the DSAR `due_at` is one month out, and is surfaced when close;
- `request_my_data` is refused for an under-13, and returns the open request rather than filing a second;
- read-only mode blocks tenant writes;
- a support session without a support reference or a reason is refused;
- owner alerts fire once per source row;
- endpoint cases.

**Checkpoint 14A:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 14B — The console

Build the console screens (§3.5) and the tenant-side pieces.

**Playwright:**
- a superadmin provisions, suspends and restores an account;
- opens a support session, and the tenant's admin sees the banner;
- a pupil files a data request, and it appears in the DSAR queue.

---

## 8. Definition of done

**The plan's M3 exit:**
- The superadmin can provision, suspend and restore accounts.
- Support sessions are time-boxed, visible to the tenant and fully audited.
- Erasure anonymises without deleting safeguarding records.
- A SAR export produces a complete bundle within the statutory deadline.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-14-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- the erasure field list and the foreign-key review;
- the SAR bundle format;
- the Engagement derivation;
- the charts ruling, if it was still open.
