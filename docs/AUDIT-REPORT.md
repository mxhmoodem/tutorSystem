# All Aces — Full project audit: repo ↔ docs ↔ phase prompts

*Read-only audit, 9 December 2026. The only file this run created is this one.*

---

## 1. Summary

**Build state: Phase 0a scaffold.**
- The `klasio` monorepo has one commit (6 Jul 2026): workspaces, strict TypeScript, CI running typecheck, lint and build, a `GET /health` stub and a "coming soon" page.
- It has no migrations, so there are no tables, policies or tests yet.
- Phase 0's own exit criteria aren't met. That includes `/v1/health`, `packages/ui`, the not-found route, the Supabase steps in CI, `release.yml`, the runbook's env names and a `start` script.
- Everything else lives in the prototype (`tutorSystem`), which is the behavioural spec.

**The canonical docs agree with each other mechanically.** The plan and reference v5 reconcile exactly:

| Item | Count |
|---|---|
| Tables (Part I = RLS matrix = plan) | 125 |
| Views | 44 |
| Endpoints | 42 |
| RPCs | 77 |
| RLS helpers | 17 |

The disagreements sit around those two documents: in the standards files, in a few reference rules that can't be enforced as written, in the phase prompts, and in the scaffold.

**84 findings: 16 P0 · 43 P1 · 22 P2 · 3 P3.** By area: Docs 33 · Prompts 40 · API 6 · Repo 3 · DB 1 · Web 1. There are also 25 founder questions (§7) and 39 proposed doc edits (§8).

The headlines:
- **The 19 phase prompts can't be used as they are.**
  - They were written on 16 Jul against the 21-phase plan and reference v3, and they follow a different phase order.
  - They never build staff sign-in, MFA, `writes_allowed()` or `in_support_session()`.
  - Eleven of them grant reads the reference forbids (teachers see every pupil; superadmins see tenant data; pupils see unreleased marks).
  - They create 79 of the 125 tables.
  - Every pending divergence the brief listed (groups, per-session cover, the 4-tier rating enum, VAT in jsonb, attempt counting) is in a prompt. The reference later decided the opposite each time, so the prompts change.
- **There are three different CLAUDE.md files.** The one in the monorepo still uses the July product name, points at a reference that defines `ai_feedback` and an Anthropic endpoint, and lists an `anthropic` client. The newest one (`docs/all-aces-monorepo-CLAUDE.md`) contradicts the plan on sessions, Redis and MFA scope, and drops the styling, globals and git rules.
- **Four reference rules can't be enforced as written:**
  - a teacher's two-column UPDATE on `classes`, which as written also lets them change `hourly_rate`;
  - direct DELETE on `memberships`, which bypasses the last-admin invariant;
  - message edits, which skip the safeguarding scan and keep no history;
  - pupils can't read any teacher's name.

### Top 10 to resolve first

| # | Do this | Findings | Question |
|---|---|---|---|
| 1 | Pick one CLAUDE.md, merge CL-B and CL-C into `klasio/CLAUDE.md`, and delete the other copies | D-07, D-08, D-15, D-01 | Q1 |
| 2 | Purge the stale July reference and the `anthropic` client from the monorepo; un-ignore `docs/` and move reference/plan/runbook v5 in | D-01, D-14 | Q22 |
| 3 | Decide the session model (cookie vs bearer, and how PostgREST and Realtime authenticate) before writing Phase 1 | D-02 | Q2 |
| 4 | Regenerate the prompts from the plan (one per phase, 23), with the canonical read and write patterns, staff login + MFA, and teacher scope | PR-02, PR-04, PR-05, PR-06, PR-07 | Q11 |
| 5 | Name the mechanism for column-scoped and invariant-protected writes (`classes` background, `centres.code`, `memberships`) | D-03, D-05 | Q7 |
| 6 | Close the message-edit hole in the safeguarding pipeline | D-04 | Q8 |
| 7 | Pick the RLS test runner, then rewrite `supabase/tests/README.md` (drop `ai_feedback` and `klayo-dev`; add the plan's actors) | D-12, D-13 | Q3 |
| 8 | Settle the newest CLAUDE.md against the plan on audited reads, MFA scope and Redis | D-09, D-10, D-11 | Q4–Q6 |
| 9 | Add a pupil-readable staff display-name path | D-06 | Q18 |
| 10 | Finish Phase 0: `/v1/health` + `/v1/version`, runbook env names with fail-fast validation and JWKS, a `start` script, `packages/ui`, the not-found route, the Supabase and Playwright steps in CI, and `release.yml` | API-01, API-02, API-03, WEB-01, REPO-01, DB-01 | Q9 |

---

## 2. Inventory

### 2.1 What was audited, and the short names used below

The brief assumed one monorepo with the specs, standards and prompts all inside it. That isn't how the files are laid out. The run started in the **prototype** repo, which holds the canonical specs. The **monorepo** is a sibling checkout. The prompts, the TODO and one version of CLAUDE.md live only on OneDrive.

| Short name | Source | Path | Notes |
|---|---|---|---|
| **PROTO** | S1 | `tutorSystem/` (this repo, = the future `klasio-prototype`) | localStorage prototype; 116 tracked files; git clean |
| **MONO** | S1 | `../klasio/` | npm-workspaces monorepo; one commit `24c881e chore: initial monorepo scaffold` (6 Jul 2026); git clean |
| **MKT** | S1 (context) | `../klasio-marketing/` | Next.js; 2 commits; `package.json` name `klayo-marketing` |
| **CL-A** | S2 | `../klasio/CLAUDE.md` | 220 lines, July product name, §1–§13. **The only CLAUDE.md in a repo** |
| **CL-B** | S2 | `OneDrive/Desktop/Klasio Dev Plan/CLAUDE.md` | 258 lines, September product name, §1–§14, 19 Sep 2026. **The audit brief's § numbers refer to this file** |
| **CL-C** | S2 | `docs/all-aces-monorepo-CLAUDE.md` | 254 lines, 29 Sep 2026; a security-first rewrite with no § numbers |
| **TESTS-README** | S2 | `../klasio/supabase/tests/README.md` | identical to `OneDrive/…/supabase README.md` |
| **DB-README** | S2 | `../klasio/packages/db/README.md` | identical to `OneDrive/…/packages README.md` |
| **PNI** | S2 | `../klasio/docs/PHASE-N-INVENTORY.md` | template; MONO's `docs/` is git-ignored |
| **REF** | S3 | `docs/AllAces-Data-Layer-Reference.md` | **v5**, 2,589 lines |
| **PLAN** | S3 | `docs/all-aces-development-plan.md` | 23 phases, decisions #1–#63, 762 lines |
| **RUN** | S3 | `docs/all-aces-setup-runbook.md` | Sept 2026 revision |
| **SB-README** | S3 | `supabase/README.md` (PROTO) | rewritten per RUN L406 |
| **TODO** | S3 | `OneDrive/Desktop/Klasio Dev Plan/KLASIO TODO.md` | 52 bullets; not in any repo (the brief expected `docs/KLASIO_TODO.md`) |
| **P0…P18** | S4 | `OneDrive/Desktop/Klasio Dev Plan/Prompts/klasio-phase-N-prompt.md` | 19 prompts, 16 Jul 2026 23:52. Cited as `pN:L` |
| **KIT** | S4 (extra) | `class-covers-kit/class-covers-kit/CLAUDE_CODE_PROMPT.md` (PROTO) | a 20th Claude Code prompt (decision #63) |

**Inputs not found:** `docs/prompts/` (in either repo), `docs/klasio-doc-reconciliation-fixes.md` (anywhere), `docs/SETUP-TODO.md` (named by CL-B L20). No `.docx` sits in either repo's `docs/`, so no conversion was needed; pandoc isn't installed anyway.

**Stale duplicates outside the repos** (not audited as canonical):
- `OneDrive/…/Docs/` and `Downloads/files (1)/` hold the **16 Jul** reference (v3, 83 tables) and plan (21 phases) that the prompts were written against.
- `Downloads/files (1)/` also holds an older copy of the prompts. Prompts 0–4 and 18 differ by hash from the OneDrive copies.

### 2.2 Repo trees (depth 3, generated and vendored folders omitted)

**MONO** — workspaces `apps/*`, `packages/*` (root `package.json`):
```
klasio/
├─ .github/workflows/ci.yml
├─ apps/
│  ├─ api/   .env.example · package.json · tsconfig.json · src/{app.ts, env.ts, server.ts, lib/supabaseAdmin.ts, plugins/.gitkeep, routes/health.ts}
│  └─ web/   .env.example · index.html · vite.config.ts · public/.gitkeep · src/{main.tsx, env.ts, vite-env.d.ts, app/router.tsx, app/routes/{__root.tsx,index.tsx,index.module.css}, components/.gitkeep, lib/{supabase.ts,queryClient.ts}, styles/global.css}
├─ packages/
│  ├─ db/      README.md · src/{index.ts, types.gen.ts}
│  └─ shared/  src/{index.ts, env/index.ts, schemas/.gitkeep}
├─ supabase/   config.toml · seed.sql · migrations/.gitkeep · tests/README.md
├─ docs/       (git-ignored) Klayo-Data-Layer-Reference.md · PHASE-N-INVENTORY.md
└─ CLAUDE.md · README.md · eslint.config.js · tsconfig.base.json · .nvmrc (22) · .prettierrc · .editorconfig · .gitattributes
```
There is no `packages/ui`, `e2e/`, `features/`, `components/ui/`, `services/` or `release.yml`.

**PROTO** — no workspaces (`package.json` has `playwright-core` only):
- 31 root `*.jsx` page and store files, `index.html` and `404.html`
- `mocks/` (21 `*.mock.jsx`)
- `docs/` (REF, PLAN, RUN, CL-C, `SOLO-DEMO-INVENTORY.md`)
- `supabase/README.md`
- `class-covers-kit/` (KIT, a TS/React kit, a template SQL file)
- `scripts/class-covers/`
- `design_extract/` (a legacy design export)
- `INVENTORY.md`

### 2.3 Database objects

| Migration | Tables | Policies | Functions | Triggers | Views | RLS enabled |
|---|---|---|---|---|---|---|
| *(none — `supabase/migrations/` holds only `.gitkeep`)* | 0 | 0 | 0 | 0 | 0 | — |

`supabase/seed.sql` is a 3-line header comment. `packages/db/src/types.gen.ts` is a 10-line hand-written placeholder.

### 2.4 API routes (MONO `apps/api`)

| Method | Path | File |
|---|---|---|
| GET | `/health` → `{ status: 'ok', version }` | `apps/api/src/routes/health.ts:8` |

### 2.5 Web routes and NAV_CONFIG

- **MONO `apps/web`:** one route, `/` (a "Coming soon" page, `app/routes/index.tsx`). It has no NAV_CONFIG, no AppProvider and no not-found route.
- **PROTO `NAV_CONFIG`** (`shared.jsx:515`), the behavioural spec:
  - roles `superadmin`, `admin`, `teacher`, `student` (solo registers `NAV_CONFIG.solo` from `index.html:236`)
  - 37 page ids: `dashboard, centres, users, revenue, pricing, engagement, support, security, system, storage, controls, settings, students, teachers, people, classes, subjects, schedule, attendance, resources, invoices, timesheets, reports, analytics, comms:safeguarding, team, plans, timetable, lesson_planner, homework, progress, tracking, timesheet, homework:assignments, homework:submitted, homework:results, sessions`

### 2.6 Phase inventories

No `docs/PHASE-<N>-INVENTORY.md` exists anywhere, so no phase is claimed complete. MONO has only the template `docs/PHASE-N-INVENTORY.md`, and it's git-ignored. PROTO has `INVENTORY.md` and `docs/SOLO-DEMO-INVENTORY.md`, which describe the prototype rather than a phase.

### 2.7 Phase prompts

There are 19 prompts (P0–P18) plus KIT. They follow **their own 19-phase sequence**, not PLAN's 23-phase order. Mapped by content:

| Prompt | Prompt's own title | Implements PLAN phase(s) |
|---|---|---|
| P0 | Skeleton & Environments | 0 |
| P1 | Shared Foundations (UI Kit, Global State, Test Harness) | 0 (structure) + 1 (harness, switcher UI) |
| P2 | Tenancy & Identity Spine | 1 (subset) |
| P3 | Files (R2) & Email (Outbox) | 2 |
| P4 | Students & Welfare | 1 (welfare tables) |
| P5 | Onboarding & Access ("Milestone M1") | 1 (auth, claims) + parts of 14/15 (`jobs`, import) |
| P6 | Academic Structure & Grade Model | 3 (part) — builds `groups`, which PLAN #31 defers |
| P7 | Classes, Scheduling & Enrolment | 3 (part) |
| P8 | Attendance & Timesheets ("M2") | 4 |
| P9 | Assessments & Results | 6 |
| P10 | Homework | 8 |
| P11 | Lesson Planner & Trackers ("M3") | 12b |
| P12 | Invoicing | 7 |
| P13 | Comms A — Announcements & Notifications | 5 + 11 |
| P14 | Comms B — Messaging & Safeguarding ("M4") | 9 + 10 |
| P15 | Reports ("M5") | 8b |
| P16 | Billing & Plans | 13 (+ Phase 1 `plans`/`subscriptions`/`feature_flags`) |
| P17 | Superadmin & Compliance ("M6") | 14 |
| P18 | Hardening & Launch | 16 + 18 |
| KIT | Class covers | 3 (decision #63 slice) |

**No prompt** covers PLAN Phases **12** (Analytics Exports), **12c** (Resources), **13b** (Solo), **15** (Bulk import, partly absorbed by P5) and **17** (Marketing). See §5.

### 2.8 Scripts

| package.json | Scripts |
|---|---|
| MONO root | `dev`, `build`, `typecheck`, `lint`, `format`, `format:check` |
| `apps/api` | `dev`, `build` (= `tsc --noEmit`), `typecheck`, `lint` |
| `apps/web` | `dev`, `build`, `preview`, `typecheck`, `lint` |
| `packages/db` | `build`, `typecheck`, `lint` |
| `packages/shared` | `build`, `typecheck`, `lint` |
| PROTO root | `test` (npm placeholder that exits 1) |

These scripts are **absent**: `test`, `test:integration`, `test:isolation`, `db:types` and `start`.

### 2.9 Build state

**MONO is a Phase 0a scaffold, not a complete Phase 0.**

What exists:
- the workspaces (minus `packages/ui`)
- strict TypeScript, ESLint and Prettier
- CI running typecheck, lint and build
- a `GET /health` stub
- a web shell

Phase 0's own exit criteria (PLAN L104–113, RUN D1/D2/D4) are not met:
- no `/v1/health` or `/v1/version`
- no `packages/ui` or `e2e/`
- no not-found route
- no release workflow
- no Supabase steps in CI
- no staging deploy

**PROTO is the behavioural spec.** Everything below is scored on that basis. A missing Phase 1+ table is **not** a finding. A Phase 0 gap, and any doc or prompt defect that would mislead Phase 0 or Phase 1, **is**.

---

## 3. Findings

Severity: **P0** blocker (security, RLS, safeguarding, tenancy, secrets, AI or parent role, or incompatible schemas between prompts) · **P1** must fix before the next phase · **P2** should fix · **P3** needs a founder decision.

| ID | Sev | Area | Finding | Evidence | Conflicts with | Recommended resolution | File(s) to change |
|---|---|---|---|---|---|---|---|
| **D-01** | P0 | Docs | **The monorepo's standards point agents at a stale reference that defines AI features, and CL-A itself lists an AI SDK client.** Any agent that follows MONO's CLAUDE.md §2 would read it. | `../klasio/CLAUDE.md:17` (→ `docs/Klayo-Data-Layer-Reference.docx` v2, 77 tables), `:130` and `:189` (`anthropic` service client); `../klasio/docs/Klayo-Data-Layer-Reference.md:146` (`ai_marking`), `:476–484` (`ai_feedback`), `:940`, `:1010–1014` ("Anthropic API call"), `:1099` (`approve_feedback`) | PLAN #12 L26; REF L7, L33; CL-B §4 L43 and §14 L249; CL-C L48 | Replace MONO's CLAUDE.md with the merged canonical file (Q1). Delete `docs/Klayo-Data-Layer-Reference.md` and copy REF/PLAN/RUN v5 into `klasio/docs/` (RUN D1 L256). Drop `anthropic` from every service-client list | `../klasio/CLAUDE.md`, `../klasio/docs/` |
| **D-02** | P0 | Docs | **Two incompatible session architectures.** CL-C makes sessions HttpOnly `__Host-` cookies set by the API, and says the web app never reads, writes or stores a token. REF and PLAN route plain CRUD and Realtime **from the browser straight to Supabase**, which authenticates by a bearer JWT that the browser must send to another site. Neither doc describes a proxy or a refresh path, so Phase 1 can't satisfy both | CL-C L39, L53–56, L162, L167; REF L2354, L2365 ("returns the AAL1 session"), L2585–2589; PLAN L352 (Realtime "auth via RLS"); CL-B §10 L124 ("auth (Bearer JWT → request.user)"); P1:L72 (session from supabase-js) | each other | Founder decides (Q2). Record the chosen model in REF Part III and PLAN Phase 1 (where the access token lives, how it refreshes, how PostgREST and Realtime authenticate), then align CL-C and CL-B | REF, PLAN, CL-C, CL-B |
| **D-03** | P0 | Docs | **REF lets teachers UPDATE their own `classes` rows "for two columns only", but names no way to enforce that.** RLS can't restrict columns (REF's own convention), and there's no column GRANT, trigger or RPC. REF says the endpoint writes "with the caller's session, so RLS decides". Built literally, a teacher can PATCH `hourly_rate` (which `generate_invoices` bills families from), `teacher_id` and other columns through PostgREST | REF L2250 vs L49 ("RLS decides rows, not columns"); L2397, L2399; L2512 (`hourly_rate` → invoices); KIT L86 (proposes a SECURITY DEFINER function instead); P7:L18 ("teacher (own classes, limited columns)") | REF L49; PLAN #46 (admin owns class fields) | Name the mechanism (Q7). For example: an RPC `set_class_background(class, preset, icon)` with SECURITY DEFINER that the endpoint calls, and **no** teacher UPDATE policy on `classes`. Add a Phase 3 test: "teacher UPDATE of any other `classes` column is denied" | REF (§2 `classes`, matrix, Part III), PLAN Phase 3 tests |
| **D-04** | P0 | Docs | **Message edits bypass the safeguarding scan and destroy evidence.** Senders may UPDATE `messages` inside an "edit window" whose length is never defined. The flag scan runs only on INSERT, and the earlier body isn't kept. A sender can turn a flagged message into something harmless, or send something harmless and edit it later. Yet REF says the pipeline "cannot be bypassed" | REF L2306 ("sender (edit window)"), L1406 ("Sending = INSERT; triggers flag"), L1416 (`edited_at`, no history), L2589; PLAN L346 (INSERT-only scan); P14:L19, L23 | REF L2589; CL-C L44 (append-only safeguarding), L201–206 | Q8. Either forbid edits in any thread with a pupil participant, or add an UPDATE trigger that re-scans and appends the old body to an append-only revisions table (with RLS and isolation tests). Define the window length | REF §9 + matrix, PLAN Phase 9 |
| **PR-04** | P0 | Prompts | **Staff sign-in and MFA are never built.** P1 builds `/login` as a browser-side Supabase email+password form. No prompt creates `POST /v1/auth/staff/login`, `/mfa/verify`, `auth_attempts`, `account_lockouts`, Turnstile or TOTP enrolment. Signup and invite acceptance create password-only staff, and P17 adds MFA later "with a grace period" | P1:L82; P2:L75; P5:L24, L28; P17:L32; zero prompt hits for `auth_attempts`/`account_lockouts` | PLAN #20 L34, L128–130, L140; REF L2362, L2365–2366, L2376; RUN decision 5 L23 | Regenerate the Phase 1 prompt from PLAN L117–140 (Q11) | P1, P2, P5, P17 |
| **PR-05** | P0 | Prompts | **The two canonical RLS patterns don't exist in any prompt.** No prompt creates `writes_allowed()`, `in_support_session()`, `privacy_flag()`, `plan_capability()` or `plan_limit()`. `support_sessions` first appears in P17. Every policy from P2 to P16 would need rewriting, which is exactly the retrofit PLAN warns against | grep of P0–P18: zero hits; P17:L11; P2:L29–52 (policies without `writes_allowed`) | PLAN L122–124; REF L2076–2098, L2100; CL-C L105 | Regenerate the prompts. The Phase 1 prompt ships all 17 REF helpers, and every later policy uses the canonical read and write patterns | P2–P17 |
| **PR-06** | P0 | Prompts | **Superadmins read tenant data directly, at any time.** Support sessions have no time cap, need no support reference, and are invisible to the tenant. Earlier prompts grant `is_superadmin()` SELECT on tenant tables, including `consents` and files | P2:L46–50; P3:L23; P4:L23–27; P17:L11, L13, L15, L25, L26 | REF L2063, L2100, L2330, L2346–2348, L1822; PLAN #30 L44, L516, L518; CL-C L98 | Remove superadmin from tenant policies. Tenant reads go only through `in_support_session()`, with sessions capped at 60 minutes, tied to a support reference and visible to the tenant | P2, P3, P4, P17 |
| **PR-07** | P0 | Prompts | **Teacher scope widened to "centre staff" on per-student tables, and pupils can read `group_members`.** Any teacher reads every pupil's record, enrolments, attendance, results and submissions. No prompt includes PLAN L136's test ("another teacher's pupil … rows are invisible") | P2:L50 (`students`); P6:L20 (`group_members`, "centre members" incl. pupils); P7:L18 (`enrolments`); P8:L23 (`attendance_records`); P9:L14 (`results`, `assessments`); P10:L15 (`submissions`, `answers`) | REF L2102, L2237, L2262–2263, L2267–2268, L2281–2282; PLAN L136; CL-C L99 | Use `is_my_student()` as each REF matrix row says, and add PLAN L136's teacher-scope tests to each prompt | P2, P6, P7, P8, P9, P10 |
| **PR-08** | P0 | Prompts | **Cover access never expires.** `is_my_student()` passes for anyone who "covers a session of" a class, with no date bound, so one cover lesson grants permanent access to those pupils, including emergency contacts | P7:L16; the test checks only the grant (P7:L45) | REF L2069 ("covering today"); PLAN L136 ("for the covered dates only"); CL-C L230 | Bound access by the `class_cover` date range per REF, and add an expiry test | P7 |
| **PR-10** | P0 | Prompts | **Safeguarding files can be read by all centre staff and superadmins, and hard-deleted** once `retained_until` passes | P3:L21, L23, L31 | REF L1521–1529, L2312, L2348, L2385; PLAN L151; CL-C L183 | Restrict reads to linked-entity viewers, the uploader and centre_admin. Tombstone the safeguarding category; never delete it | P3 |
| **PR-11** | P0 | Prompts | **Consents, guardians and families can be read by all centre staff and superadmins** | P4:L23–24, L27 | REF L2238–2239, L2242, L2348 | Follow the REF matrix rows | P4 |
| **PR-12** | P0 | Prompts | **Invoices, lines, schedules and payments can be read by all centre staff and by students.** A pupil would see siblings' invoice lines | P12:L18 | REF L2294–2297; REF L29 ("invoices are admin-only") | Admin and owner only; no student read | P12 |
| **PR-13** | P0 | Prompts | **Messaging breaks the safeguarding rules.** Pupils can start threads under the `standard` and `open` presets, and attachments are allowed in pupil threads. `raise_concern(student, …)` is teacher-only, with no colleague subject, `source` or `restricted` flag, so a concern about a DSL is visible to that DSL. The raiser can't see their own concern's status | P14:L13, L16, L23, L26, L29, L33 | REF L2119, L2122, L1456–1494, L2309; PLAN #43 L57, L371, L377; divergence L669; CL-C L201–206 | Regenerate from PLAN Phases 9–10 | P14 |
| **PR-14** | P0 | Prompts | **Reports can be read by all centre staff, and admins can delete them at any status** | P15:L16 | REF L2286; PLAN #27 L41 (`report_perm(perm_view_others)`) | Follow the REF matrix | P15 |
| **PR-15** | P0 | Prompts | **Two tables ship without RLS, and a GET changes state.** `register_unlocks` and `attendance_amendments` get no policies (tests cover "five tables" of seven). `GET /v1/exports/timesheets?markExported=true` flips rows to `exported`, takes the tenant from `?centreId`, and has no CSV-injection guard | P8:L16–17, L23, L35, L55 | PLAN L206 (cross-tenant tests on both); CL-B §14 L252; CL-C L42, L56, L135 | Add the policies and tests. Make export-and-mark a POST or RPC (see D-32) | P8 |
| **PR-16** | P0 | Prompts | **Pupils see marks before they're released.** Pupils read `submissions` and `answers` directly, so auto-marked `score` and `marks_awarded` show before `marks_released_at` | P10:L15, L20 | REF L2281–2282 (column gate via `v_my_submissions`/`v_my_answers`), L49 | Pupils read only through the `v_my_*` views | P10 |
| **D-05** | P1 | Docs | **More column and invariant rules with no named mechanism.** `centres` UPDATE says "never `code`", and only a test enforces it. `memberships` allows direct UPDATE and DELETE by centre_admin with "role + dsl_role changes audited". But the last-admin and owner invariants live only inside `set_member_role`, and auditing a direct UPDATE needs a trigger REF doesn't name. A direct PostgREST DELETE can remove a centre's last admin or the owner's membership | REF L2234, L2236, L2117–2118 ("enforced by a constraint, a trigger or an RPC"), L2495–2496; PLAN L136 (tests only the `code` case) | REF L2115 ("never by the UI alone") | Q7. Make role and DSL changes RPC-only, or name BEFORE UPDATE/DELETE triggers. State how `centres.code` is guarded (trigger or column GRANT). Add tests | REF §1 + matrix, PLAN Phase 1 tests |
| **D-06** | P1 | Docs | **A pupil can't read any teacher's name.** `profiles` SELECT is "self; staff in a shared centre", and views run as `security_invoker`. So `v_class_summary`'s effective teacher, announcement authors and message senders all resolve to nothing for pupils, though decision #60 shows pupils "who" teaches the session | REF L2235, L122 (`display_name` "what … other users see"), L2126; PLAN #60 L74 | PLAN #60 | Q18. Add a display-name-only read path for pupils, e.g. `v_staff_directory` (`id`, `display_name`, `avatar_file_id` for staff who share a class with the caller), to REF Part II and PLAN Phase 1 | REF, PLAN |
| **D-07** | P1 | Docs | **There are three divergent CLAUDE.md files.** Only CL-A (July, old product name) is in a repo. The brief and the prompts use CL-B's section numbers, and CL-B is only on OneDrive. CL-C (newest, in PROTO `docs/`) is a different document. CL-A L3 and CL-B L3 both say "this file wins" | Hashes differ (`ac8dd9…`, `f45cc9…`, `fb0012…`); CL-A L1; CL-B L1; CL-C L1 | each other | Merge into one file at `klasio/CLAUDE.md` (Q1). Delete the OneDrive copy and `docs/all-aces-monorepo-CLAUDE.md` after merging | CL-A, CL-B, CL-C |
| **D-08** | P1 | Docs | **CL-C, the newest standards file, drops rules the others carry:** no Tailwind (CSS Modules and tokens), no parent role, the seven globals, NAV_CONFIG, query keys, vertical-slice order, the ban on git writes, comment rules and the phase inventory. If CL-C replaces CL-A, all of these disappear | CL-C has zero hits for `Tailwind`, `tokens.css`, `parent`, `AppProvider`, `NAV_CONFIG`, `queryKey`, `slice order`, `PHASE-N-INVENTORY`; CL-B §3.3–3.4 L28–29, §6, §7, §8, §14 L248–258 | PLAN #1, #2, #13, DoD L622 | Merge (Q1): CL-B's engineering sections plus CL-C's security sections | CL-C (or the merged file) |
| **D-09** | P1 | Docs | **Redis.** CL-C requires `@fastify/rate-limit` "backed by Redis — not the in-memory default". A locked decision and both other CLAUDE files forbid Redis | CL-C L143 | PLAN #14 L28; CL-A L96, L219; CL-B §11 L133, §14 L256 | Q4 | CL-C |
| **D-10** | P1 | Docs | **CL-C narrows MFA.** It makes TOTP mandatory only for `centre_admin` and DSL holders, while PLAN, REF and RUN require it for every staff sign-in | CL-C L61 | PLAN #20 L34, divergence L671; REF L2376; RUN B2 L146 ("every staff session must reach AAL2") | Q5 | CL-C |
| **D-11** | P1 | Docs | **Audited reads.** CL-C says safeguarding, health, emergency-contact and consent records are "never read through plain PostgREST", only through an audited endpoint or RPC. REF grants plain SELECT policies on all four, and Part III defines no audited read path | CL-C L43, L107, L232; REF L2240–2242, L2309–2310; Part III L2352–2582 | each other | Q6 | REF or CL-C |
| **D-12** | P1 | Docs | **The RLS test runner is undecided, and the repo implements neither option.** The docs offer Vitest (`test:integration`, `test:isolation -w apps/api`, a TS harness) or pgTAP (`supabase test db`), and PLAN contradicts itself (#5 vs #8). MONO has no `test` script and no vitest, and CI runs no tests | PLAN #5 L19 vs #8 L22; CL-A L100; CL-B §12 L137; TESTS-README L13–21; RUN L327, L341; SB-README L22, L65; CL-C L24, L243; MONO root `package.json`; `ci.yml` L26–33 | each other | Q3. Then update PLAN #5, CL-B §12 and TESTS-README, and add the scripts and CI steps | PLAN, CL-B, TESTS-README, `../klasio/package.json`, `ci.yml` |
| **D-13** | P1 | Docs | **TESTS-README is stale and partly wrong.** <br>• Outdated: a `klayo-dev` cloud project, an `is_dsl=true` fixture, an `ai_feedback` row, and a `student_health` rule that omits the teacher `privacy_flag` path. <br>• It claims a required CI job `isolation-tests` that doesn't exist. <br>• The fixture lacks the actors PLAN L136 needs: superadmin with a support session, account owner, dual-role admin+teacher, covering teacher, DSL lead/deputy. <br>• Its extra-assertions table misses `consents`, `safeguarding_incidents` (raiser/restricted), `centre_privacy_settings`, `platform_settings` (readable only via `v_platform_status`), `files` (INSERT service-role only) and the `v_my_*` column gates | TESTS-README L11, L15, L39–46, L162, L167, L177; `ci.yml` L10–33 (only job `verify`); REF L2237, L2241–2242, L2281–2282, L2309, L2312, L2318, L2329 | PLAN #8, #12, L136; REF matrix | Rewrite after Q3 | `../klasio/supabase/tests/README.md` |
| **D-14** | P1 | Docs | **MONO git-ignores `docs/`,** so canonical docs and phase inventories can't be committed. RUN's "move the three docs into `klasio/docs/`" hasn't happened, and `docs/` holds only the stale July reference (D-01) | `../klasio/.gitignore:21–22`; `git status --ignored` → `!! docs/` | RUN D1 L249, L256; PLAN DoD L622; CL-A §2 L19 | Q22 | `../klasio/.gitignore`, `../klasio/docs/` |
| **D-15** | P1 | Docs | **The standards cite the wrong reference.** CL-B says "`docs/Klasio-Data-Layer-Reference.docx` (v2) — all 77 tables", and CL-A says the same with the July product name. CL-B also names `docs/SETUP-TODO.md`, which exists nowhere. REF is v5 `.md`, 125 tables | CL-A L17; CL-B §2 L17, L20 | REF L1, L64; PLAN L5; RUN L408; CL-C L9 | Update the authority table (§8, edit 1) | CL-A/CL-B (merged file) |
| **D-16** | P1 | Docs | **`packages/ui` contradiction** (suspect 4) | §4 #4 | PLAN #1, #6 | Q9. Then fix CL-B §13's tree, lookup table and "third package" rule, PLAN Phase 0 L109, and CL-C's Stack | CL-B, CL-C, PLAN |
| **D-17** | P1 | Docs | **Where schemas, formatters and the Supabase client factory live** (suspect 5) | §4 #5 | PLAN #3 L17 | `packages/shared` for schemas, formatters and constants. State where client factories live (DB-README vs RUN D1 L245 / CL-C L22) | CL-B §8, CL-B §13 L160, RUN D1 L245, CL-C L22, DB-README |
| **DB-01** | P1 | DB | **Typegen isn't wired up.** `types.gen.ts` is a hand-written placeholder and there's no `db:types` script. DB-README says "CI will fail if they drift", but CI has no such step | `packages/db/src/types.gen.ts:1–10`; MONO `package.json` scripts; DB-README L25, L28; `ci.yml` | CL-B §3.3 L28, §13 L230; PLAN slice order L90 | Add `db:types` (`supabase gen types typescript --local > packages/db/src/types.gen.ts`) and a CI drift check | `../klasio/package.json`, `ci.yml` |
| **API-01** | P1 | API | **The health route is `GET /health`,** with no `/v1` prefix and no `GET /v1/version`. Railway's health check at `/v1/health` would fail | `apps/api/src/routes/health.ts:8`; MONO `README.md:46` | PLAN L108, L113; REF L2456–2457; RUN decision 16 L34, B4 L174; CL-B §10 L124 | Register under `/v1` and add `/v1/version` (build SHA and deploy time) | `apps/api/src/routes/health.ts`, `README.md` |
| **API-02** | P1 | API | **The env schema uses deprecated key names, lacks most runbook variables, and never fails fast.** <br>• Deprecated: `SUPABASE_SERVICE_ROLE_KEY` and `VITE_SUPABASE_ANON_KEY`. <br>• Missing: `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `DATABASE_URL`, `WEB_ORIGIN`, `MARKETING_ORIGIN`, `R2_*`, `TURNSTILE_SECRET_KEY`, `RESEND_*`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_TURNSTILE_SITE_KEY`. <br>• Every field has a default | `packages/shared/src/env/index.ts:3–10, 14, 28`; `apps/api/.env.example:9–10`; `apps/web/.env.example:3`; `apps/api/src/lib/supabaseAdmin.ts:16–22`; `apps/web/src/lib/supabase.ts:7` | RUN decision 4 L22, D4 L283–313; SB-README L79–82, L100–110; CL-C L40, L167, L191 | Rename to the exact D4 names. Make them required (no defaults) outside `development`. Verify JWTs against JWKS in the auth plugin | `packages/shared/src/env/index.ts`, both `.env.example`, `supabaseAdmin.ts`, `lib/supabase.ts` |
| **API-03** | P1 | API | **The API can't start on Railway.** There's no `start` script, and `build` is `tsc --noEmit`, so `dist/server.js` (the `main` entry) is never produced. RUN's start command is `npm run start --workspace apps/api` | `apps/api/package.json` (scripts `dev, build, typecheck, lint`; `"main": "dist/server.js"`) | RUN B4 L172 | Emit JS on build and add `start` | `apps/api/package.json`, `apps/api/tsconfig.json` |
| **WEB-01** | P1 | Web | **The Phase 0 structure is missing.** There's no catch-all not-found route and no `packages/ui`, so no `tokens.css` or `global.css` there. There's no `features/`, `components/ui/` or `e2e/`. `global.css` sits in `apps/web/src/styles/` with a system font stack | `apps/web/src/app/router.tsx:5` (one route); `apps/web/src/styles/global.css:3–10`; tree §2.2 | PLAN L104, L109–110; RUN D1 L246, L248; CL-B §7 L91–92, L97 | Finish Phase 0 per PLAN L101–113 once Q9 is answered | `apps/web`, new `packages/ui`, `e2e/` |
| **REPO-01** | P1 | Repo | **CI and the release flow are incomplete.** `ci.yml` runs typecheck, lint and build only: no `supabase start`, `db reset` or `test db`, and no Playwright. There's no `release.yml` and no staging deploy, so Phase 0's exit criteria can't be met | `.github/workflows/ci.yml:3–4` ("deploy pipeline … intentionally NOT wired"), L26–33 | PLAN L113; RUN D1 L250, D2 L261–270, D4 L327 | Add the Supabase and Playwright steps and `release.yml` | `.github/workflows/` |
| **PR-01** | P1 | Prompts | **The prompts aren't in the repo or under version control.** `docs/prompts/` doesn't exist. The prompts live on OneDrive, and an older copy in Downloads differs by hash for P0–P4 and P18 | §2.1; `md5sum` in §10 | brief S4; PLAN L5 (the docs are the authority) | After regenerating (PR-02), commit the prompts to `klasio/docs/prompts/` and delete the stray copies | `klasio/docs/prompts/` |
| **PR-02** | P1 | Prompts | **The prompts follow an older, different plan.** They were written on 16 Jul against the 21-phase plan and REF v3. <br>• They use their own phase order and milestone labels: P5 "M1", P8 "M2", P11 "M3", P14 "M4", P15 "M5", P17 "M6" (PLAN puts M1 at 8b, M2 at 13, M3 at 14 and so on). <br>• Several tell the builder to override REF and "record for reference v4", and REF v4/v5 then decided the opposite. <br>• **No prompt creates 46 of REF's 125 tables**, and PLAN Phases 12, 12c, 13b, 15 and 17 have no prompt | P0:L8 ("v3 (~83 tables)"); P5:L16 ("77"); P6:L15, P7:L35, P12:L20, P15:L14 ("record for reference v4"); §5; PLAN L3, L598–607 | PLAN (authority on phase order, L5) | Q11 | all prompts |
| **PR-03** | P1 | Prompts | **The prompts instruct git writes:** commit, PR, branch or push | P0:L81; P1:L133; P2:L92; P3:L67; P4:L58; P5:L67; P6:L49; P7:L54; P17:L33; P18:L42–43; KIT L80 | CL-B §3.4 L29, §14 L258 | Replace with "leave the work in the tree and suggest a commit message" | all prompts, KIT |
| **PR-09** | P1 | Prompts | **P0 scaffolds the wrong repo shape:** `apps/marketing` and `packages/config`, no `packages/shared`, and Turborepo from day one. P18 then builds marketing inside the monorepo | P0:L20, L23–33, L36, L79; P18:L30 | PLAN #6 L20, #19 L33, L572; RUN decisions 9–10 L27–28, D1 L239–253 | Regenerate P0 per PLAN Phase 0 and RUN D1 | P0, P18 |
| **PR-17** | P1 | Prompts | **P2's tenancy spine diverges from REF v5:** <br>• The ownership invariant is inverted: the owner needs no membership, and `transfer_ownership` touches none. <br>• `set_member_role` doesn't protect the owner. <br>• `auth_account_id()` returns one value instead of an array. <br>• `audit_log` lacks `actor_role`, `ip` and `support_session_id`. <br>• `accounts.plan` stores a plan code. <br>• A SECURITY DEFINER `log_audit()` is callable by any user, so audit rows can be forged. <br>• `centres.code`, `accounts.status` and `owner_profile_id` can be updated directly | P2:L15, L20, L34, L35, L40, L46–47, L51, L56, L58, L68 | REF L2065, L2117–2118, L2319, L2497, L1625–1627, L1712; PLAN #25 L39, L126, L136 | Regenerate from PLAN Phase 1 | P2 |
| **PR-18** | P1 | Prompts | **P0 and P1 bake in deprecated keys and weak JWT checks.** They use `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` and `SUPABASE_SERVICE_ROLE_KEY`, put the service client in `packages/db`, and check JWTs with `auth.getUser(token)` instead of JWKS with a pinned algorithm and `iss`/`aud`/`exp` checks | P0:L44, L53, L65; P1:L94 | RUN decision 4 L22, D4; DB-README L123; CL-C L40, L57 | Use the D4 names, put the secret-key client in `apps/api/src/lib`, and verify against JWKS | P0, P1 |
| **PR-19** | P1 | Prompts | **P1's foundations contradict locked decisions:** <br>• React Router instead of TanStack Router. <br>• `featureFlags` stubbed until Phase 16, though PLAN ships flags in Phase 1. <br>• Zod schemas, formatters and hooks placed in `packages/db` (repeated in P6, P7, P10 and P15). <br>• The nav config conflicts with #49 and #41 and lacks ids that later prompts use | P1:L61, L77, L82, L86–90; P6:L35; P7:L30; P10:L11; P15:L11; P4:L9, L38–39; P5:L42–47 | PLAN #3 L17, #32 L46, #41 L55, #49 L63; DB-README L15, L79–88; CL-B §13 L238 | Regenerate | P1 (+P6, P7, P10, P15) |
| **PR-20** | P1 | Prompts | **P3's files design diverges:** <br>• The category vocabulary differs from REF. <br>• Quota is keyed by `accounts.plan`. <br>• The R2 object key includes the user's filename, and validation is client-side. <br>• There's no `writes_allowed()`. <br>• `storage_reconciliations` and the nightly reconciliation are left out | P3:L13, L27–32, L29, L47 | REF L1516, L2072, L2098; PLAN L147, L153; CL-C L132, L175–182 | Regenerate from PLAN Phase 2 | P3 |
| **PR-21** | P1 | Prompts | **P5's onboarding and auth diverge:** <br>• Lockouts live in `students` columns, last 15 minutes, and are visible to readers, because RLS can't hide columns. <br>• A null `dob` isn't treated as under-13. <br>• Login is PIN-only, with no `code_changed` handling. <br>• `/v1/signup` has no `signups_enabled` check, idempotency, solo accounts, trial or `?plan=`, and returns a distinct duplicate-email error (account enumeration). <br>• No Turnstile. <br>• `jobs` is created early, with a different shape. <br>• Claim slips are printed by the browser. <br>• `/v1/invites` bypasses `invite_member` | P5:L16, L24, L25, L29–32, L45 | PLAN #14, #21, #22, #38, L130, L132, L512, divergence L700; REF L49, L156, L299–326, L1862–1879, L2362–2367, L2430–2432, L2494; CL-C L63–65 | Regenerate from PLAN Phase 1 | P5 |
| **PR-22** | P1 | Prompts | **Synthetic student emails can collide across accounts.** They're built from the centre slug, which is unique only within one account | P4:L38; P5:L36; P2:L16 | REF L98 (`centres.code` is platform-unique); SB-README L90 | Build them from `centres.code` or the student id | P4, P5 |
| **PR-23** | P1 | Prompts | **Groups, deferred by decision #31, run through five prompts:** `groups`/`group_members` with a `kind` column, class dimensions as foreign keys to groups, `group` homework targets, announcement audiences, and report tags mapped to year-group names. REF kept `class_dimensions` and removed `group` targets | P6:L15–16, L24–25, L41; P7:L11; P10:L10, L35; P13:L13, L21; P15:L12, L19; KIT L13 | PLAN #31 L45, L223, L657; REF L31, L381–391, L882 | Q12 | P6, P7, P10, P13, P15, KIT |
| **PR-24** | P1 | Prompts | **Cover is stored per session** (`sessions.cover_teacher_id`) instead of as `class_cover` ranges plus `v_effective_teacher`. P7's own `regenerate_sessions` deletes future sessions, so covers get lost, and nothing is audited | P7:L5, L13, L23–24, L35, L37; P8:L14, L26 | PLAN L174, L645; REF L616–628, L2507 | Q13 | P7, P8 |
| **PR-25** | P1 | Prompts | **Most of Phase 3 has no prompt.** <br>• Missing tables: `class_settings` (and its insert trigger), `class_change_requests`, `tags`, `taggables`, `waiting_list_entries`, `staff_availability`, `staff_blackout_dates`, `class_dimensions`, `class_cover`. <br>• Missing endpoints: the calendar feed and the class-background endpoint. <br>• P7 adds `waitlisted` enrolments and `enrolments.target_grade_band_id`, omits `plan_limit(max_students)`, and invents three views | §5 Phase 3 row; P7:L14, L21, L29 | PLAN L168–184, #28, #46, #55, #63; REF L569, L686, L2503 | Regenerate from PLAN Phase 3 | P6, P7 |
| **PR-26** | P1 | Prompts | **P8's register and timesheet model diverges:** <br>• Backfill sits in `centre_settings.features` and the amend window is a hardcoded 24 h, not `centre_register_settings`. <br>• Lateness is "never stored", but REF stores `register_late`. <br>• Cover registers derive `type=cover`, where REF uses `teaching` for `delivered_by`. <br>• `derived_amount` is stored. <br>• Staff read their whole `staff_details` row; REF's `v_my_staff_record` omits `notes` and `ni_number_ref`. <br>• No anchored periods, `staff_leave` or `centre_timesheet_policy`. <br>• Unlock audits are untested. <br>• P7's teacher UPDATE on `sessions` is never revoked. <br>• PostHog has no consent gate | P8:L14, L19, L23, L26, L30, L31, L40, L46, L55; P7:L18, L50 | PLAN #33 L51, #52 L66, L191–206; REF L537–557, L789–798, L2270, L2274; CL-C L218 | Regenerate from PLAN Phase 4 | P7, P8 |
| **PR-27** | P1 | Prompts | **P9 and P10 diverge on results and homework:** <br>• `v_at_risk_students` instead of REF's `v_student_risk`. <br>• Thresholds in `grading_defaults` jsonb, read by a view. <br>• Targets on enrolments rather than `student_targets`. <br>• No `v_student_scores`. <br>• 6 of the 10 question types. <br>• `marked` and `returned` mean different things than in REF. <br>• No `start_homework` or `attempt_count`; submissions are pre-created on publish. <br>• New unpinned dependencies: `mathlive`, KaTeX and a PDF parser | P9:L8, L20–23, L28, L30; P10:L11, L19–21, L24–25, L28 | PLAN #28, #33, #50, L246, L298, L647; REF L923–924, L2184, L2578; CL-B §3.6 L31 | Q16; regenerate from PLAN Phases 6 and 8 | P9, P10 |
| **PR-28** | P1 | Prompts | **P11 ignores the split between lessons and planned lessons, and pupil sharing.** It has one `lesson_plans` table with a body (no `lessons`, no `fork_lesson`). Tracker `type` has 3 kinds where REF has 7. It says "no student access to any of it", and it attaches files via `file_links` where REF uses only `resource_links` | P11:L9, L11, L14, L17 | PLAN #47 L61, #60 L74, L430–438; REF L1116, L1136–1167, L1539, L2291 | Regenerate from PLAN Phase 12b | P11 |
| **PR-29** | P1 | Prompts | **P12's invoicing diverges:** <br>• VAT sits in `centre_settings.finance` jsonb, with no tax mode. <br>• No `reverse_payment`; "negative adjustments" are allowed instead. <br>• Method and status names differ from REF. <br>• The reminder cooldown comes from outbox history (72 h) rather than `invoice_reminders`. <br>• PDFs are filed under the deletable category `other`. <br>• It adds a `/remind` endpoint | P12:L16, L20, L26, L29, L31, L59 | PLAN #18, #33, L261–263, L704; REF L1173, L1189, L1233, L1271–1283, L1516, L1527, L2196; CL-C L152 | Q15; regenerate from PLAN Phase 7 | P12 |
| **PR-30** | P1 | Prompts | **P16's billing contradicts settled decisions:** <br>• Plan codes `basic\|growth\|pro`, declared "canonical". <br>• Limit keys `student_seats`, `teacher_seats` and `storage_gb`. <br>• An `accounts.plan` mirror. <br>• Limits enforced without `plan_limit()` or `plan_capability()`. <br>• Maintenance stored as a feature flag. <br>• No Stripe price-id columns, and the trial left open. <br>• A 10 GB storage add-on. <br>• An incomplete list of webhook events | P16:L11, L15, L16, L29, L35, L46, L53 | PLAN #25, #32, #35, #37, L468–480, L573; REF L1697–1712, L1576, L1776–1788; RUN C1 L188–192 | Regenerate from PLAN Phase 13 | P16 |
| **PR-31** | P1 | Prompts | **P13's announcements and notifications diverge:** <br>• `announcement_scopes` instead of `announcement_targets` with uuid references. <br>• Platform announcements fan out to staff, where REF says centre admins only. <br>• No approval gate. <br>• Non-critical notifications for under-13s default **on**, and pupils aged 13+ get email | P13:L12–13, L16, L18, L21 | PLAN #34 L47, #61 L75, L231, L235, L400; REF L1358–1361, L1687–1689, L2301 | Regenerate from PLAN Phases 5 and 11 | P13 |
| **PR-32** | P1 | Prompts | **P14's flag model diverges.** It writes one flag row per rule hit, where REF has one permanent row per message with `reasons[]`. There's no immutable `monitored` stamp. The concern button is only on the profile and roster, where PLAN puts it in the app header on every screen. The class stream and escalation contacts are missing | P14:L11, L14, L20, L36 | PLAN #43 L57, L342–379, divergence L670; REF L1386, L1418–1433 | Regenerate from PLAN Phases 9–10 | P14 |
| **PR-33** | P1 | Prompts | **P15's reports diverge:** <br>• A fixed 4-tier `rating` enum plus `report_ratings`, where REF uses `rating_scales`/`rating_levels`. <br>• The rule cascade is inverted (priority first). <br>• Tags are matched as text. <br>• No `archived` status. <br>• `/v1/reports/:id/*`, though REF renamed these to `/v1/student-reports/` to avoid exactly this collision. <br>• `v_upcoming_reports` instead of `v_reports_due`. <br>• No `centre_report_settings`, `report_perm()`, or signature/standards gate | P15:L12–14, L19, L34, L42 | PLAN #26, #27, L313–325; REF L962, L971, L1007–1036, L2193, L2420–2421, L2429 | Q14; regenerate from PLAN Phase 8b | P15 |
| **PR-34** | P1 | Prompts | **P17 has compliance flaws:** <br>• Suspension works by emptying `auth_centre_ids()`. REF makes a suspended account read-only via `writes_allowed()`, and safeguarding is never frozen. <br>• The support-session id goes into the audit `meta`. <br>• Erasure deletes the auth user while `profiles` cascades (from P2), so erasure either fails or deletes records that must survive. <br>• The SAR bundle includes invoices that carry siblings' lines | P17:L15, L19–21, L41; P2:L17 | PLAN #35 L48, L512, L533; REF L54, L1627; CL-C L44, L217 | Regenerate from PLAN Phase 14 | P17, P2 |
| **PR-35** | P1 | Prompts | **P18 misses content from PLAN Phases 16–18:** <br>• No AADC review items or retention sweeps. <br>• The pricing page uses "Basic/Growth/Pro". <br>• No `tutoros.* → klasio.*` cutover. <br>• The uptime monitor covers only `/v1/health`. <br>• It cites "Part IV views", but REF has no Part IV | P18:L6, L10, L30–31, L38 | PLAN L556–565, L573, L587, L591; RUN C6 L214–219 | Regenerate from PLAN Phases 16–18 | P18 |
| **PR-39** | P1 | Prompts | **The KIT prompt conflicts with REF and PLAN:** <br>• Endpoint `PUT /classes/:classId/cover`, where REF has `PUT /v1/classes/:id/background`. <br>• Task 7 lets the agent choose service-role access with no tests, or a definer function, whereas REF says the caller's session plus RLS (see D-03). <br>• D15 audits "if a log exists", where REF says "Not audited". <br>• The template ALTERs an existing table, though PLAN creates `classes` with these columns in the same Phase 3 slice. <br>• The template header says "the teacher's chosen background", but #63 lets an admin change any class and a teacher only their own | KIT L13, L46, L54, L80, L86; `…/TEMPLATE_class_covers.sql:1, 13–15` | REF L2250, L2397; PLAN #63 L77, L168; CL-B §12 L140 | Fold KIT into the regenerated Phase 3 prompt, using REF's path and the D-03 mechanism | KIT, TEMPLATE |
| **D-18** | P2 | Docs | **Seeds path** (suspect 14) | §4 #14 | RUN D1 L247 | Q10 | CL-A/CL-B, PNI L95, P0, P2 |
| **D-19** | P2 | Docs | **Marketing timing and stack** (suspect 7). PLAN Phase 0 wires `klasio-marketing`, while RUN says Phase 17. CL-A says Astro. MKT already exists, named `klayo-marketing` | PLAN L107; RUN L75, L161, L336; CL-A L146 vs L11; MKT `package.json` | PLAN #19 L33 | Q20 | PLAN, CL-A, MKT |
| **D-20** | P2 | Docs | **PLAN's footer is stale.** It still says "pre-Phase 0, prototype only; no monorepo, CI, or `/v1/health` exists yet" | PLAN L762 | MONO commit `24c881e`, `ci.yml` | §8 edit 15 | PLAN |
| **D-21** | P2 | Docs | **PNI inverts the authority order.** It says "if the plan and the inventory conflict, the inventory wins", against what PLAN, REF and CL-C state. It also cites `docs/klayo-development-plan.md` and `supabase/seed/` | PNI L3, L95, L121 | PLAN L5–7; REF L9; CL-C L13 | Q21 | PNI |
| **D-22** | P2 | Docs | **CL-A uses `pnpm`, but the repo is npm** | CL-A L27, L100, L105 | MONO `package.json` (`packageManager npm@10.9.3`); PLAN #6 | Use `npm run` | CL-A |
| **D-23** | P2 | Docs | **Roles and DSL wording** (suspect 13): "five roles" including Account Owner; DSL called a "flag"; `activeRole` includes `account_owner`; the fixture uses `is_dsl=true` | CL-A L9; CL-B §1 L9, §11 L132; TESTS-README L45 | REF L7, L2067–2068; PLAN #15–#16 | §8 edit 2; define `activeRole`'s values | CL-B, TESTS-README |
| **D-24** | P2 | Docs | **The TESTS-README template uses `select('*')`, banner comments and bare TODOs** (suspect 19) | TESTS-README L56, L67, L82, L90–150 | DB-README L124; CL-B §6 L72, L74; CL-C L120 | §4 #19 | TESTS-README |
| **D-25** | P2 | Docs | **The "endpoints only for secrets, auth, webhooks and heavy jobs" rule doesn't cover two REF endpoints:** `PUT /v1/classes/:id/background` (registry validation) and the public, cached `GET /v1/plans` | CL-A L89; CL-B §10 L126 | REF L2397–2399, L2438 | Q23 | CL-B (merged) |
| **D-26** | P2 | Docs | **REF never says which schema holds the SECURITY DEFINER helpers.** RUN says a schema the Data API doesn't expose, and REF's policy snippets call the helpers unqualified | REF L2056–2078, L2083–2110; RUN B2 L148; CL-C L102 | — | State the schema (e.g. `private`) and `search_path` in REF Part II | REF |
| **D-27** | P2 | Docs | **PLAN Phase 0 contradicts itself on CI.** The bullet says "lint, typecheck, build"; the exit criteria include `supabase db reset`; RUN adds `supabase test db` and Playwright | PLAN L106, L113; RUN D4 L327 | — | Align PLAN L106 with RUN D4 | PLAN |
| **D-28** | P2 | Docs | **Brand colour** (suspect 17). PROTO's accent is `#4F46E5` while CLAUDE says `#0F9D7F`. KIT's CSS falls back to `#5b21fb` and uses token names not in CL-B §7 (`--color-primary`, `--color-border`, …). The gap isn't in PLAN's divergence table | `shared.jsx:36`; KIT `CoverPicker.module.css` L93–246; MKT `src/`; CL-B §7 L91 | CL-A L11, CL-B L11 | Q19. Add a divergence row and map KIT's tokens to CL-B's names (KIT L84 already plans this token pass) | PLAN (divergences), KIT CSS |
| **D-29** | P2 | Docs | **REF contradicts itself on whether `set_active_term` is audited** | REF L349 ("the audited `set_active_term` RPC") vs L2505 (Audited "—") | — | Pick one (P6:L12 assumes audited) | REF |
| **D-30** | P2 | Docs | **Small structural slips.** Decision #33 sits after #37. Phase 10 has two "Exit" lines. RUN's stage C runs C1, C2, C3, C6, C4, C5 | PLAN L50–51, L383, L385; RUN L184–229 | — | Reorder and merge | PLAN, RUN |
| **D-33** | P2 | Docs | **Invoice PDFs have nowhere to be recorded.** `POST /v1/invoices/:id/pdf` "stores to R2, returns a file reference", but `invoices` has no `pdf_file_id` (reports have one) and `file_links.entity_type` has no `invoice` value | REF L2405, L1063 (reports only), L1539 | — | Add `invoices.pdf_file_id` or an `invoice` entity type | REF §8 |
| **API-04** | P2 | API | **Dependencies aren't pinned.** 21 version ranges use `^`, and internal dependencies use `*` | MONO `package.json`, `apps/*/package.json`, `packages/*/package.json` | CL-A §3.5 L29; CL-B §3.6 L31 | Pin exact versions | all `package.json` |
| **API-05** | P2 | API | **Missing before the first tenant route:** a CORS plugin driven by `WEB_ORIGIN`, an error-envelope handler, helmet and rate limiting (`plugins/` is empty). The local port is 8787, where RUN says 3000 | `apps/api/src/app.ts:6–13`; `plugins/.gitkeep`; `env/index.ts:24`; `apps/api/.env.example:3` | CL-B §5 L51, §10 L124; RUN D4 L300, L333; CL-C L143–146 | Add these in Phase 1, and settle on one local port | `apps/api/src/`, RUN or env |
| **API-06** | P2 | API | **Comment conventions broken.** There's multi-paragraph JSDoc in app code, and a comment that will go stale ("The only endpoint in the Phase 0a scaffold") | `apps/api/src/lib/supabaseAdmin.ts:5–14`; `apps/api/src/routes/health.ts:5`; `packages/shared/src/env/index.ts:3–10` | CL-B §6 L56, L80–81 | Trim to one-line comments that explain why | those files |
| **REPO-02** | P2 | Repo | **GitHub Actions are pinned to tags, not SHAs** | `ci.yml:15, 18` | CL-C L242 | Pin to SHAs | `ci.yml` |
| **N-01** | P2 | Repo | **Old product naming throughout MONO and MKT** (suspect 10) | 21 tracked MONO files, including `package.json` names, `supabase/config.toml:3`, `apps/web/index.html:6`, `index.tsx:14`; MKT `package.json` | Product name All Aces (REF L33) | Rename `@klayo/*` → `@klasio/*` and the rest. KIT already imports `@klasio/shared` (KIT L32) | MONO, MKT |
| **PR-36** | P2 | Prompts | **Slice order is broken.** Tests come after UI in P3–P17, and typegen isn't a step in P8–P12 | e.g. P3:L43–55; P12 WP4/WP5; P13 WP3/WP4 | PLAN L83–95; CL-B §3.3 L28 | Order the work packages migration → … → tests → UI | prompts |
| **PR-37** | P2 | Prompts | **Definitions of done differ from PLAN's.** P12–P18 have no lint, typecheck or test step, and most prompts have no preview deploy, seeds or "no mocks" rule. Every prompt writes `PHASE-N-INVENTORY.md` at Step 0 as a discovery note, not as a record of what shipped | PLAN L611–622 vs each prompt's DoD | PLAN DoD; PNI L3 | Paste PLAN's DoD verbatim into each prompt | prompts |
| **PR-38** | P2 | Prompts | **Prompts cite CL-A's section numbers and a non-existent file.** "CLAUDE.md §10" is CL-A's number for the no-Redis rule (CL-B §11), and they name `docs/SETUP-TODO.md` | P0:L86; P1:L97; P3:L63; P5:L33; P8:L45 | CL-B §11 L133; RUN | Cite rules by name, not section number | prompts |
| **D-31** | P3 | Docs | **Open ruling:** a safeguarding concern about the account owner, who is often also the DSL lead, has no in-app reader. Needed by Phase 10 | PLAN L626–632; REF L19 | — | Q17 | PLAN, REF |
| **D-32** | P3 | Docs | **REF gaps the prompts exposed:** no typed home for at-risk thresholds (just "centre thresholds"); no session-generation horizon setting; nothing moves a timesheet entry to `exported` or writes `exported_amount` (the export is a GET) | REF L2184, L794–795, L2429; PLAN L195 | PLAN #33 (typed settings) | Q24 | REF |
| **PR-40** | P3 | Prompts | **Prompts propose things REF has no answer for:** <br>• a `POST /v1/students` endpoint for single students; <br>• an endpoint for accepting staff invitations; <br>• under-13 consent by emailed magic link with a held PIN (REF captures consent on the claim page); <br>• an AAL2 condition inside `is_superadmin()` | P4:L35, L38, L54; P5:L27–31; P17:L36 | REF L256–258, L270, L2063, L2358–2371 | Q25 | REF and/or prompts |

---

## 4. Known-suspect results (Pass A)

The suspects in the brief were written against the **July** docs. Several have been fixed since, and some numbers have moved. Each verdict below is scored against the current files.

| # | Suspect | Verdict | Evidence |
|---|---|---|---|
| 1 | Reference version and size | **Confirmed (numbers moved)** | CL-B §2 L17 cites `docs/Klasio-Data-Layer-Reference.docx (v2)`, 77 tables. CL-A L17 cites `docs/Klayo-Data-Layer-Reference.docx (v2)`, 77 tables. REF is now **v5** (REF L1), "~125 tables across twelve domains" (L64), and a mechanical count of Part I `#### \`table\`` headings gives **exactly 125**. The 16 Jul copy (v3, "~83 tables across eleven domains") is what the suspect quoted and what P0:L8 still cites. PLAN L5 and RUN L408 agree on v5. CL-C L9 is the only standards file that is current. → D-15 |
| 2 | Local development (Docker vs cloud dev) | **Partly** | PLAN #8 (L22) **has** been updated to Docker with no cloud dev project, matching RUN decision 1 (L19) and RUN L399. TESTS-README L11 still says "the `klayo-dev` cloud project in development". PLAN also contradicts itself: #5 (L19) "Vitest · integration suite against local Supabase" sits next to #8 "the pgTAP suite". → D-12, D-13 |
| 3 | R2 jurisdiction vs location hint | **Refuted (fixed)** | PLAN #9 L23 says "EU jurisdiction, not a location hint"; RUN L29, L92 and L400 and CL-C L215 agree. No current doc says "location hint" as the decision. |
| 4 | `packages/ui` | **Confirmed** | PLAN #1 L15, #6 L20, Phase 0 L104, RUN decision 10 L28 and D1 L246 include `packages/ui`. CL-B §5 L52 (barrel `packages/ui/src/index.ts`), §7 L91–92 (`packages/ui/src/styles/tokens.css`, `global.css`) and §8 L105 agree. **But** CL-B §13 tree L150–181 has no `packages/ui`, puts primitives in `apps/web/src/components/ui/` (L157, L216) and styles in `apps/web/src/styles/` (L161), and L240 says "a third package needs a written reason". PLAN Phase 0 L109 also seeds `components/ui/`. CL-C Stack L19–25 omits `packages/ui`. MONO has none. → D-16 |
| 5 | Where schemas and helpers live | **Confirmed (and wider)** | CL-B §8 L108 has schemas in `packages/db/src/schemas/`, and L109 has format helpers in `packages/db/src/format/` (CL-A L71–72 the same). CL-B §13 L170/L206/L221, PLAN #3 L17, DB-README L15 ("Everything else — schemas, formatters, constants — lives in `packages/shared`. This package is intentionally narrow"), RUN D1 L244 and CL-C L23/L129 all say `packages/shared`. CL-B §13 L160 also lists "formatters" under `apps/web/src/lib/`. Separately, RUN D1 L245 and CL-C L22 put a "Supabase client factory" in `packages/db`, while DB-README L10–13 and L94 keep the browser client in `apps/web/src/lib/supabase.ts`. → D-17 |
| 6 | Health check path | **Refuted in docs, confirmed in code** | PLAN Phase 0 L108 now says `GET /v1/health` → `200 { status: "ok" }` plus `GET /v1/version`, matching REF L2456–2457, RUN decision 16 (L34) and B4 L174. MONO implements `GET /health` only (`apps/api/src/routes/health.ts:8`; MONO `README.md:46`). → API-01 |
| 7 | Marketing site | **Confirmed** | PLAN Phase 0 L107 wires the Vercel project `klasio-marketing`. RUN A3 L75, B3 L161 and D4 L336 say Phase 17. PLAN #19 L33 says Next.js in a separate repo (also L572). CL-A L146 says "Astro → Vercel", which contradicts its own L11 ("Next.js") and PLAN #19. **No** current doc puts marketing in the monorepo or on Cloudflare Pages. **P0:L26 and P18:L30 do put it in the monorepo** (`apps/marketing`). MKT already exists locally as `klayo-marketing`, although RUN A3 L75 says "created in Phase 17, not now". → D-19, PR-09 |
| 8 | RLS test runner | **Confirmed — the repo implements none** | Vitest: CL-B §12 L137 (`npm run test:integration`), CL-A L100 (`pnpm test:integration`), PLAN #5 L19, TESTS-README L13–21 (`npm run test:isolation -w apps/api`, `.test.ts`, "ephemeral Postgres instance" in CI). pgTAP: PLAN #8 L22, RUN L327 and L341 (`supabase test db`), SB-README L22 and L65, CL-C L24 and L243. **MONO:** no `test`, `test:integration` or `test:isolation` script; no vitest dependency; no files in `supabase/tests/` other than README; CI (`ci.yml` L26–33) runs typecheck, lint and build only. → D-12 |
| 9 | AI remnants | **Confirmed (worse than suspected)** | TESTS-README L167 has an `ai_feedback` row. CL-A L130 and L189 list an **`anthropic`** service client in `apps/api/src/lib`. MONO's local `docs/Klayo-Data-Layer-Reference.md` (git-ignored, but it is the file CL-A §2 points to) defines `ai_feedback` (L476–484), consent type `ai_marking` (L146), a "Homework AI" endpoint `POST /v1/homework/submissions/:id/draft-feedback` described as "Anthropic API call" (L1010–1014) and `approve_feedback` (L1099). PROTO is clean: the only hits are "replaces the AI-feedback feature" (`Reports.jsx:3`, `INVENTORY.md:258`) and SB-README L115 ("**no** `ai_feedback` table"). No `openai`/`llm`/`gpt` anywhere. → D-01, D-13 |
| 10 | Old names | **Confirmed** | `klayo` appears in **21 tracked MONO files**: package names `@klayo/*`, `README.md`, CL-A, `supabase/config.toml:3` (`project_id = "klayo"`), `apps/web/index.html:6`, the `index.tsx:14` heading, the env schemas and `tsconfig.base.json` paths. It also appears in PNI L3 and L121 (`docs/klayo-development-plan.md`), TESTS-README L11 (`klayo-dev`) and MKT `package.json` (`klayo-marketing`). In PROTO, `tutoros.*` storage keys and `students.tutoros.app` are intentional and recorded (PLAN divergences L663 and L711, Phase 18 L587). The prototype's original working name appears only in `INVENTORY.md` (3×) and `design_extract/` (legacy export). `tutorSystem` appears in `package.json` (repo URL) and RUN L73 and L9, which name the pending transfer. → N-01 |
| 11 | Supabase key names | **Refuted in docs, confirmed in code** | REF Conventions L47 now defines "system / service-role" as the Railway service using the **secret key (`sb_secret_…`)**. RUN decision 4 L22, B2 L139–140 and D4 L302–305, SB-README L79–82 and CL-C L40 and L167 all use publishable/secret keys + JWKS. CL-B §10 L125 and §14 L253 still say "service-role" with no key definition. **MONO code** uses the legacy names: `SUPABASE_SERVICE_ROLE_KEY` (`apps/api/.env.example:9–10`, `packages/shared/src/env/index.ts:28`, `apps/api/src/lib/supabaseAdmin.ts:16–22`) and `VITE_SUPABASE_ANON_KEY` (`apps/web/.env.example:3`, `env/index.ts:14`, `apps/web/src/lib/supabase.ts:7`). There is no JWKS verification and no `SUPABASE_JWKS_URL`. → API-02 |
| 12 | Staff sign-in through the API | **Refuted in docs, confirmed in prompts** | REF Part III L2365–2366 lists `POST /v1/auth/staff/login` and `/mfa/verify`. The note at L2376 and the lockout policy at L326 say the API owns lockouts. `auth_attempts` and `account_lockouts` are Part I tables and matrix rows. PLAN Phase 1 L128–130 no longer depends on Supabase Auth hooks (REF L27 records the removal). **P1:L82** builds staff login as a browser-side Supabase email+password form, and **no prompt** creates `auth_attempts`, `account_lockouts` or the staff login/MFA endpoints. → PR-04 |
| 13 | Roles and DSL | **Partly** | CL-B §1 L9 (and CL-A L9) says "Five roles — Superadmin, Account Owner, Centre Admin, Teacher, Student" and "DSL … is a capability flag". REF L7, PLAN #15 L29 and #16 L30 say membership roles are only centre_admin, teacher and student; superadmin is a platform claim; ownership is the field `accounts.owner_profile_id`; DSL is `memberships.dsl_role = lead \| deputy`. TESTS-README L45 uses `is_dsl=true` as a fixture attribute, and P4:L60 says "flip `is_dsl`". **Helper functions that exist in code: none** (no migrations). REF defines `is_dsl(centre)` (`dsl_role IS NOT NULL`, L2068) and `is_account_owner(account)` (L2067). CL-B §11 L132 gates PostHog on `activeRole ∈ {account_owner, …}`, a value set REF doesn't define. → D-23 |
| 14 | Seeds path | **Confirmed** | `supabase/seed/` (directory): CL-A L83, L197 and L205; CL-B §9 L120 and §13 L179, L234 and L242; PNI L95; P0:L30 and L74 (`supabase/seed/seed.sql`). `supabase/seed.sql` (file): RUN D1 L247, SB-README L24, CL-C L24. **MONO has `supabase/seed.sql`.** → D-18 |
| 15 | Stripe price ids | **Refuted (decided)** | RUN C1 L192: "Price ids: stored on `plans.stripe_price_id_monthly` / `stripe_price_id_yearly` with the amounts … in `stripe_amount_*`". RUN L405 agrees. REF `plans` defines `stripe_price_id_monthly/yearly` and `stripe_amount_monthly/yearly`. PLAN Phase 13 L468 agrees. The only document that leaves it open is **P16:L11**: its `plans` has no Stripe columns, its codes are `basic\|growth\|pro`, and P16:L53 leaves the trial open. → PR-30 |
| 16 | Phase count | **Confirmed (the numbers moved)** | PLAN L3 says "**23 phases**": 0–18 plus 8b, 12b, 12c and 13b (the suspect's "21" is the July plan). There are 19 prompts (P0–P18, plus KIT), and **they don't follow PLAN's numbering** (§2.7). By content, PLAN phases **12, 12c, 13b, 15 and 17 have no prompt**, and 8b and 12b are covered by P15 and P11. → PR-02, §5 |
| 17 | Brand colour | **Confirmed** | CL-A L11 and CL-B L11 and §7 L91 say accent `#0F9D7F`. **PROTO's design-system accent is `#4F46E5`** (indigo, `shared.jsx:36`, used 24× across `.jsx`/`.html`). `#0F9D7F` appears only as a fallback (`studentData.jsx:479`, `teacherGrades.jsx:54`). `#5B21FB` (old indigo) appears as **fallbacks in KIT CSS** (`CoverPicker.module.css` L122, 162, 212, 214, 218, 246), which PLAN #63 L77 says will be copied into `apps/web`, and once in MKT `src/`. PROTO source holds **177 distinct hex literals** (top files: `classCovers.jsx` 123, `Homework.jsx` 66, `shared.jsx` 58, `Reports.jsx` 55, `AdminPages.jsx` 50); `tokens.css` doesn't exist yet. MONO has **0** hex literals. The brand-colour gap isn't in PLAN's divergence table (L636–718). → D-28 |
| 18 | Reconciliation doc | **Confirmed absent — and no longer referenced** | `klasio-doc-reconciliation-fixes.md` is in neither repo nor anywhere under the user's Documents, Downloads, Desktop or OneDrive. A grep for `reconciliation-fixes\|arbiter\|Gap Analysis` across REF, PLAN, RUN, CL-A/B/C, SB-README, TESTS-README, DB-README and PNI returns **nothing**: the current docs no longer depend on it. PLAN L7 and REF L9 make PLAN + REF the authority, with gaps recorded in PLAN's divergence table. Only the brief itself still names it. No finding. |
| 19 | Self-violations in TESTS-README | **Confirmed — they're template placeholders, but should still be fixed** | `select('*')` at L56, L67 and L104 (DB-README rule 5 L124; CL-C L120 "Never `select *`"). Banner comments at L90–92, L118–120, L130–132, L138–140 and L146–148 (CL-B §6 L72). Bare `TODO`s at L82, 95, 100, 110, 115, 126, 135, 143 and 150 (CL-B §6 L74). L76 ("Copy the template below and fill in every `TODO`") shows they're placeholders, but an agent copying the template ships them verbatim. **Fix:** use `select('id')`, nested `describe('SELECT')` blocks instead of banners, and `// TODO(owner): …` or `<fill in: …>` placeholders. → D-24 |

---

## 5. Phase-prompt coverage matrix (Pass E)

**Method.**
- **Tables per PLAN phase:** the backticked REF tables on each phase's `Tables:` line.
- **Tables a prompt creates:** its bold-listed table definitions (`- **name** — …`).
- **Endpoints:** every `/v1/…` path named in the phase or prompt.

A table that prompts only *mention* (e.g. `class_dimensions` in P6:L15, where the prompt says groups "supersede" it) counts as missing. Scripts: `coverage.mjs` and `consistency.mjs` (§10).

**Result: prompts create 79 of REF's 125 tables. Five PLAN phases have no prompt.**

### 5.1 PLAN phase → prompt

| PLAN phase | Prompt(s) | Tables in PLAN phase | Created by a prompt | Missing from every prompt | Prompt-only tables / endpoints (not in REF) | Endpoints covered | Endpoints missing |
|---|---|---|---|---|---|---|---|
| 0 Walking skeleton | P0, P1 | — | — | — | `apps/marketing`, `packages/config` (P0:L23–33) | `/v1/health`, `/v1/version` (P0:L51) | — |
| 1 Tenancy + auth | P1, P2, P4, P5; P16 (`plans`, `subscriptions`, `feature_flags`); P17 (`support_sessions`) | 26 | 19 | `student_claim_batches`, `import_drafts`, `auth_attempts`, `account_lockouts`, `platform_settings`, `centre_privacy_settings`, `trial_offers` | `POST /v1/students` (P4), `/v1/signup`, `/v1/auth/claim/:code` (P5) | `/v1/invites`, `/v1/invites/:id/resend`, `/v1/auth/student/login`, `/v1/auth/guardian-approvals/:token/confirm` | `GET /v1/plans`, `/v1/auth/signup` (P5 uses `/v1/signup`), `/v1/auth/staff/login`, `/v1/auth/staff/mfa/verify`, `/v1/auth/student/credential`, `/v1/auth/student/claim` (P5 uses `/v1/auth/claim/:code`), `POST /v1/auth/guardian-approvals`, `/v1/student-claims/batches/:id/slips` |
| 2 Files + email | P3 | 7 | 6 | `storage_reconciliations` | — | all 5 | — |
| 3 Academic core | P6, P7, KIT | 20 | 11 (`attendance_records` via P8) | `class_dimensions`, `class_settings`, `class_cover`, `class_change_requests`, `tags`, `taggables`, `waiting_list_entries`, `staff_availability`, `staff_blackout_dates` | `groups`, `group_members` (P6); `PUT /classes/:classId/cover` (KIT) | — | `GET /v1/calendar/:token.ics`, `PUT /v1/classes/:id/background` |
| 4 Register + timesheets | P8 | 9 | 6 | `centre_register_settings`, `centre_timesheet_policy`, `staff_leave` | `GET /v1/exports/timesheets?markExported` (P8:L35) | n/a | — |
| 5 Stream + announcements | P13 | 4 | 3 | `announcement_targets` | `announcement_scopes` | n/a | — |
| 6 Results | P9 | 3 | 2 | `student_targets` | — | n/a | — |
| 7 Invoicing | P12 | 8 | 6 | `centre_invoice_settings`, `invoice_reminders` | `POST /v1/invoices/:id/remind` | `pdf`, `send`, `export`, `import` | — |
| 8 Homework | P10 | 6 | 5 | `assignment_folders` | — | `/v1/homework/import-pdf` | — |
| 8b Reports (M1) | P15 | 8 | 3 | `rating_scales`, `rating_levels`, `centre_report_settings`, `report_folders`, `report_user_state` | `report_ratings`; `/v1/reports/:id/pdf\|send` | — | `/v1/student-reports/:id/pdf`, `/v1/student-reports/:id/send` |
| 9 Messaging | P14 | 7 | 5 | `class_posts`, `class_post_comments` | — | n/a | — |
| 10 Safeguarding | P14 | 3 | 2 | `safeguarding_escalation_contacts` | — | n/a | — |
| 11 Notifications | P13 | 4 | 2 | `user_preferences`, `dashboard_layouts` | — | n/a | — |
| 12 Analytics exports | **none** (P17 has `data_requests`; P8 has a timesheets-only export) | 1 | 1 | — | — | — | `GET /v1/exports/:key` |
| 12b Tracking + planner | P11 | 5 | 4 | `lessons` | — | n/a | — |
| 12c Resources | **none** | 9 | 0 | `resources`, `resource_versions`, `resource_folders`, `resource_folder_items`, `resource_shares`, `resource_access_requests`, `resource_links`, `resource_usage_events`, `resource_access_log` | — | n/a | — |
| 13 Stripe (M2) | P16 | 6 | 5 | `billing_events` | `POST /v1/billing/redeem` | `checkout`, `portal`, `webhooks/stripe` | `GET /v1/plans`, `POST /v1/admin/plans/:id/stripe-prices`, `POST /v1/billing/pause` |
| 13b Solo | **none** | — | — | — | — | — | `POST /v1/billing/pause` |
| 14 Superadmin (M3) | P17 (+P5 for `jobs`) | 3 | 3 | — | — | `admin/accounts`, `…/suspend`, `…/restore`, `privacy/erasure`, `privacy/sar-export`, `jobs/:id` (P5) | `GET /v1/admin/system-health` |
| 15 Bulk import | P5 (students), P12 (invoices) | 2 | 2 | — | — | `/v1/students/import`, `/v1/jobs/:id` | — |
| 16 Hardening (M4) | P18 (perf, load, a11y only) | — | — | — | — | — | — (the AADC review and retention sweeps are unprompted) |
| 17 Marketing (M5) | **none** (P18:L30 builds marketing inside MONO, against #19) | — | — | — | — | — | `GET /v1/plans` consumed via `MARKETING_ORIGIN` |
| 18 Launch (M6) | P18 | — | — | — | — | `/v1/health` monitored | — (the `tutoros.*` cutover is unprompted) |

### 5.2 Prompt → PLAN phase (every prompt)

| Prompt | PLAN phase(s) | Coverage note | Worst finding |
|---|---|---|---|
| P0 | 0 | wrong repo shape, deprecated env names | PR-09 |
| P1 | 0 + 1 (harness, shell) | browser staff login; React Router | PR-04 |
| P2 | 1 (7 of 26 tables) | no `writes_allowed`/`in_support_session`; superadmin reads tenants | PR-05, PR-06 |
| P3 | 2 | safeguarding files readable and deletable | PR-10 |
| P4 | 1 (welfare) | consents and families too widely readable | PR-11 |
| P5 | 1 (auth) + 15 | no MFA, lockouts in the wrong store | PR-04, PR-21 |
| P6 | 3 (taxonomy) | builds deferred `groups` | PR-23 |
| P7 | 3 (classes) | per-session cover, cover never expires | PR-08, PR-24 |
| P8 | 4 | two tables without RLS; state change on GET | PR-15 |
| P9 | 6 | teacher scope too wide | PR-07 |
| P10 | 8 | marks visible before release | PR-16 |
| P11 | 12b | no lessons/planned-lessons split | PR-28 |
| P12 | 7 | invoices readable by staff and students | PR-12 |
| P13 | 5 + 11 | groups as audiences; pupil notification defaults | PR-31 |
| P14 | 9 + 10 | pupils start threads; restricted concerns missing | PR-13 |
| P15 | 8b | reports RLS too wide; 4-tier enum | PR-14, PR-33 |
| P16 | 13 (+1) | wrong plan codes, no Stripe price ids | PR-30 |
| P17 | 14 | superadmin reads all tenant data; sessions uncapped | PR-06, PR-34 |
| P18 | 16 + 17 + 18 (part) | marketing in monorepo; no AADC review | PR-35 |
| KIT | 3 (decision #63) | write path undefined | PR-39, D-03 |

**PLAN phases with no dedicated prompt:** 12, 12c, 13b, 15 and 17. Phase 15 is partly absorbed by P5 and P12. For Phase 17, P18 builds marketing inside MONO, against #19.

**Pending divergences the brief asked about.** Each one is in the prompts, and REF v4/v5 later decided the other way, so in every case **the prompt changes, not REF**:

| Divergence | Prompts that embed it | REF/PLAN decision | Change |
|---|---|---|---|
| Groups unified with a `kind` column | P6:L15, P7:L11, P10:L10, P13:L13/L21, P15:L19, KIT L13 | #31 deferred; `class_dimensions` (REF L381) | prompts |
| Cover-teacher storage per session | P7:L13/L35, P8:L14/L26 | `class_cover` ranges + `v_effective_teacher` (PLAN L174, L645) | prompts |
| Fixed 4-tier rating enum | P15:L14 | `rating_scales` / `rating_levels` (PLAN L313, L325; REF L1007–1036) | prompts |
| VAT in `centre_settings` jsonb | P12:L20 | `centre_invoice_settings`, typed (#33; PLAN L261) | prompts |
| Attempt counting on submission | P10:L19 (no attempt model at all) | `start_homework` increments `attempt_count` (REF L2578) | prompts |

---

## 6. TODO traceability (Pass F)

Source: `OneDrive/Desktop/Klasio Dev Plan/KLASIO TODO.md`, 52 bullets, cited as `TODO:L`. The brief expected it at `docs/KLASIO_TODO.md`, which doesn't exist. Most of its questions were answered by PLAN decisions #30–#63 (Sept 2026).

**Tally:**
- **Answered:** 36
- **Partly answered:** 10. The open part is mostly UI.
- **Not covered:** 6, all UI-design tasks. None needs a schema decision.

The only partial answer with a real product ruling behind it is #33, the concern about the account owner (Q17).

| # | TODO | Bullet (abridged) | Status | Answer, or what's still open | Citation | Tables / phases a decision would touch |
|---|---|---|---|---|---|---|
| 1 | L9 | Super Admin: is a maintenance button needed on Overview if it's in settings? | Answered | Overview shows "Exit maintenance" only while maintenance is on; the switches live in Platform Controls | PLAN #35 L48, L520 | — |
| 2 | L10 | What does "export report" do? | Answered | A range-scoped board-pack export on the console dashboard | PLAN L528 | — |
| 3 | L11 | Redesign the stats box for 8 stats on all pages | Not covered | UI design task. The docs say nothing about stat-card layout | — | Phase 14 UI only |
| 4 | L12 | Centres: whole row clickable, actions in a popover; is viewing a centre audited? | Answered | Centres/accounts get a detail popover. Viewing account metadata isn't a tenant-data read; tenant data needs an audited, tenant-visible support session | PLAN L528; REF L2100, L2482 | — |
| 5 | L13 | What does "onboard centre" do? | Answered | The secondary "New account" for hand-provisioned deals → `POST /v1/admin/accounts` | PLAN L528; REF L2372 | — |
| 6 | L14 | Users page as a table; clicking shows info; is that audited? | Partly | A users directory is specified. A per-user detail view and whether opening it is audited aren't | PLAN L528 | `audit_log`; Phase 14 |
| 7 | L15 | What is "bulk message", and is it needed? | Answered | There's no bulk-message tool. Owner → admins is a platform announcement; must-land mail is lifecycle email through the outbox. The trail is `announcements` + receipts | PLAN #34 L47; PLAN L518 | — |
| 8 | L16 | Mobile or laptop only? | Partly | App-wide: "desktop-first … usable at 1024px and sane at 768px". Nothing specific for the owner console | CL-B §7 L96 | Phase 14/16 UI |
| 9 | L17 | Who can the owner announce to? | Answered | Account admins only (centre admins, which includes the owner), for all or chosen centres | PLAN #34 L47, L233; REF L2510 | — |
| 10 | L18 | How does support work? Where do tickets come from? | Answered | By email, with no in-app tickets. Support sessions reference the email thread | PLAN #30 L44, L518 | — |
| 11 | L19 | How do security, audit and data-subject requests work? | Answered | Security page (`v_suspicious_activity`, clear/block), platform audit log, DSAR queue with statutory deadlines (`data_requests`) | PLAN L134, L417, L528; #62 L76 | — |
| 12 | L20 | Where does system-health data come from? | Answered | `GET /v1/admin/system-health`: jobs, outbox, webhooks, Resend delivery, cron, reconciliation. Uptime comes from the external monitor and Sentry | REF L2458; RUN C6 | — |
| 13 | L21 | What notifications does the superadmin get? | Answered | Owner alerts from `billing_events`, `data_requests`, trial ends and seat/storage fill, each also emailed, plus a weekly digest | PLAN L522 | — |
| 14 | L22 | Maintenance vs read-only? | Answered | Maintenance = app unavailable (minutes). Read-only = works but frozen (hours). One `writes_allowed()` helper | PLAN #35 L48 | — |
| 15 | L23 | Public or private status page? | Answered | Private until an SLA or procurement asks; incidents go out as platform announcements | PLAN #36 L49; RUN A1 L55 | — |
| 16 | L24 | Feature flags now or later? | Answered | A minimal master switch + allowlist ships in Phase 1; the console ships in Phase 14 | PLAN #32 L46 | — |
| 17 | L25 | How do pricing, dashboard, landing page and Stripe connect? What's manual? Reminders? | Answered | The catalogue says what a plan *is*, Stripe what's *paid*. Sync state is derived per plan; prices are created from the console; marketing reads `GET /v1/plans` and links `/signup?plan=` | PLAN #37 L50; RUN C1 L188 | — |
| 18 | L26 | How does the admin track cloud storage? | Answered | Owner Storage page (cost vs MRR, growth, reconciliation gap); nightly `storage_reconciliations` | PLAN L153, L159, L528 | — |
| 19 | L34 | Admin overview banner alerts: always shown? None? Which stats? | Partly | The alert strip ranks alerts, shows at most three plus "+N more", and says what it checked when nothing fires. Which banner stats to show isn't specified | PLAN L182 | Phase 3+ dashboard cards |
| 20 | L35 | "Finishing up centre" banner: should it disappear? | Answered | Completion is derived; the prompt can be dismissed per centre and restored from Settings → Centre | PLAN #39 L53 | — |
| 21 | L36 | Centre code: why regenerate, and what does a change affect? | Answered | A routing key, not a credential. `change_centre_code` keeps the old code for 30 days and shows the unclaimed-slip count and a reprint link | PLAN #38 L52; REF L2493 | — |
| 22 | L37 | Remove the row actions button; make student rows clickable | Not covered | UI task (the Table system is a prototype convention, not a doc decision) | — | Phase 1/3 UI |
| 23 | L38 | Slightly redesign the student info page | Not covered | UI task | — | Phase 1/6 UI |
| 24 | L39 | Teachers page: remove the register; derive teacher attendance | Answered | Staff attendance is derived from registers | PLAN L208 | — |
| 25 | L40 | Redesign the admin classes page; send a class announcement from it? | Partly | Yes: the admin class page's "Post announcement" opens the one composer, pre-scoped. The redesign isn't covered | PLAN #40 L54, L233 | Phase 3 UI |
| 26 | L41 | Redesign the subjects page | Not covered | UI task. Phase 3 schedules "Subjects list + subject detail" without a design | PLAN L180 | Phase 3 UI |
| 27 | L42 | Banner art the teacher can assign | Answered | Class backgrounds: 48 presets plus an icon; admins can change any class, teachers their own | PLAN #63 L77 | — |
| 28 | L43 | Calendar UI; what happens when you click a class? | Partly | A session opens the right-hand session drawer. The calendar's visual design isn't specified | PLAN L182 | Phase 3 UI |
| 29 | L44 | Attendance: split the page? Stats needed? | Partly | Admin oversight is a "needs a register" list plus backfill and the unlock chooser. Layout and stats aren't specified | PLAN L208 | Phase 4 UI |
| 30 | L45 | Recheck how resources work | Answered | Fully specified: centre-scoped library, centre documents, versions, personal folders, `resource_can_open()` | PLAN #42, #48, L446–463; REF §12 L1917–2053 | — |
| 31 | L46 | Should invoices exist initially? | Answered | Yes. Invoicing is Phase 7, and the M1 exit criteria include "invoice → payment" | PLAN L258, L331 | — |
| 32 | L47 | How to separate the reports pages | Answered | Reports (the student-report product) vs Analytics (exports, admin-only) | PLAN #41 L55 | — |
| 33 | L48 | Look at safeguarding logic in more detail | Partly | Specified by #43 and Phase 10. **One ruling is still open:** a concern about the account owner | PLAN #43 L57, L366–385, L632 | `safeguarding_incidents`; Phase 10 (Q17) |
| 34 | L49 | Where does the payment method go? | Answered | Never collected. Stripe Customer Portal only, with a display mirror on the billing page | PLAN #44 L58 | — |
| 35 | L50 | Remove "free up space"? | Partly | The docs specify usage by category, pooled vs split, and a guarded delete with retention locks. They say nothing about a "free up space" suggestion tool | PLAN L151, L159 | `files`; Phase 2 UI |
| 36 | L58 | Teacher dashboard banner under different states | Answered | Ordered state machine: on leave → live now → register overdue → up next → done for today → no classes | PLAN #45 L59 | — |
| 37 | L59 | No info banner on lessons; remove the attendance button | Not covered | UI task | — | Phase 12b UI |
| 38 | L60 | Class request as a modal; how does the admin see it? | Answered | A Requests view on the admin Classes page, a nav badge, a dashboard alert, and status shown back to the teacher | PLAN #46 L60 | — |
| 39 | L61 | Should the lesson planner use class + date, or general lessons? | Answered | Lessons are reusable content; planned lessons schedule one for a class and date | PLAN #47 L61 | — |
| 40 | L62 | Revise resource logic (teacher and admin views) | Answered | As #30 above | PLAN #42, #48 | — |
| 41 | L63 | Apply the homework page's design to other pages | Not covered | UI design direction | — | all UI |
| 42 | L64 | Analytics as submenu items? Live data not needed | Answered | Analytics is a lens: a header toggle, not a sidebar sub-item | PLAN #49 L63 | — |
| 43 | L65 | How is progress tracked? Only exam results? | Answered | Two series, never blended: attainment (results) and homework (marked work). A tracker score column can count as an assessment | PLAN #50 L64 | — |
| 44 | L66 | Reports design; overdue view; are stat cards needed? | Answered | Due this week / Overdue as rail worklists; counts sit on the rail, not in stat cards | PLAN #51 L65 | — |
| 45 | L67 | Timesheets: start date, recurring dates, staff page | Answered | Periods anchored to a centre start date, with a deadline and a lock; "not yet submitted" list | PLAN #52 L66, L195, L208 | — |
| 46 | L68 | Settings: default scoring method? Working hours? | Answered | Teaching defaults are centre policy (#53); no teacher grading scale, and pupil display is a centre setting (#54); working hours are replaced by teaching availability (#55) | PLAN L67–69 | — |
| 47 | L76 | Student: do I need Up next, due soon, announcements, upcoming? | Answered | Every concept appears once: one ranked Up next; the hero shows facts, not verdicts | PLAN #56 L70 | — |
| 48 | L77 | My Classes cards for teachers too? | Answered | Table by default, with a remembered grid toggle whose cards show what the teacher owes | PLAN #57 L71 | — |
| 49 | L78 | Homework UI could do with work | Partly | The pupil list is grouped by deadline. Other homework UI work isn't specified | PLAN #58 L72 | Phase 8 UI |
| 50 | L79 | How is progress measured, and who decides? | Answered | Attainment from results and homework from marked work (#50); "on track" against the teacher's stored target (#28, #56) | PLAN L42, L64, L70 | — |
| 51 | L80 | Calendar UI for students; upcoming and history cards; clicking a lesson | Partly | A session opens a read-only session view (#60). Whether to keep the upcoming/history cards isn't specified | PLAN #60 L74 | Phase 3 UI |
| 52 | L81 | Student settings are mostly redundant — revise | Answered | One page, no tabs: read-only account; change PIN or password; in-app notification topics only; no accessibility or study-reminder controls yet; SAR for 13+ | PLAN #61 L75, #62 L76 | — |

---

## 7. Clarifications needed from the founder

These are questions only. Each lists its options with the recommended default first, and names the findings it settles.

**Standards and process**

1. **Which CLAUDE.md is canonical?** (D-07, D-08, D-15)
   (a) **Merge into one `klasio/CLAUDE.md`: CL-B's numbered engineering sections plus CL-C's security sections — recommended.**
   (b) Keep CL-B as CLAUDE.md, with CL-C as a separate `SECURITY.md` it links to.
   (c) CL-C alone.
2. **How are browser sessions held?** (D-02) This decides whether the browser can talk to PostgREST and Realtime directly, as REF assumes.
   (a) **The browser holds a short-lived access token in memory only (never localStorage) and talks to Supabase directly. The refresh token is an HttpOnly `__Host-` cookie on `api.klasio.com`, exchanged through a new refresh endpoint — recommended.** It keeps REF's architecture and most of CL-C.
   (b) Cookie-only, as CL-C says: the API proxies every PostgREST and Realtime call.
   (c) Plain supabase-js defaults (token in localStorage).
3. **Which runner owns the RLS isolation suite?** (D-12, D-13)
   (a) **pgTAP via `supabase test db` for RLS and isolation, with Vitest for unit, RPC-behaviour and endpoint tests — recommended**, as PLAN #8, RUN, SB-README and CL-C have it.
   (b) Vitest for everything (PLAN #5, CL-B §12, TESTS-README).
   (c) Both, duplicating the RLS cases.
4. **Where do rate-limit counters live?** (D-09)
   (a) **Postgres-backed store, keeping decision #14 — recommended.**
   (b) In-memory, with Railway pinned to one instance until scaling is measured.
   (c) Redis, as CL-C says; this reverses #14.
5. **Is TOTP mandatory for every staff member, or only centre admins and DSL holders?** (D-10)
   (a) **Every staff sign-in (#20) — recommended.**
   (b) Admins and DSLs only (CL-C L61).
6. **Must reads of safeguarding, health, emergency-contact and consent records go through an audited RPC or endpoint?** (D-11)
   (a) **Yes for `safeguarding_incidents`/`_notes` and `student_health`; plain RLS reads for `emergency_contacts` and `consents` — recommended.**
   (b) Yes for all four (CL-C).
   (c) No; plain RLS reads, as REF has it now.
7. **How are column-scoped writes enforced?** (D-03, D-05) This covers the class background columns, `centres.code`, and role/DSL changes on `memberships`.
   (a) **RPC-only writes (SECURITY DEFINER, auth check first, audited where REF says so), with no direct UPDATE/DELETE policy for the restricted role — recommended.**
   (b) Column-level GRANTs plus trigger guards, keeping direct PostgREST writes.
   (c) Railway endpoints using the secret key after explicit checks.
8. **Can messages be edited after sending?** (D-04)
   (a) **No edits in any thread with a pupil participant; staff-only threads may edit within N minutes, with the previous body kept append-only and the flag scan re-run — recommended.**
   (b) No edits anywhere.
   (c) Edits everywhere, with re-scan and history.
9. **Does `packages/ui` exist?** (D-16, WEB-01)
   (a) **Yes, as PLAN #1/#6 lock it: tokens, global CSS and presentation-only primitives; `apps/web/src/components/` holds shared composites only — recommended.**
   (b) No; primitives go in `apps/web/src/components/ui/`, which means amending #1 and #6.
10. **What is the seeds path?** (D-18)
    (a) **`supabase/seed.sql`, the CLI default and what MONO has — recommended.**
    (b) `supabase/seed/` with `[db.seed] sql_paths` in `config.toml`.

**Prompts**

11. **What happens to the 19 July-era prompts?** (PR-02, PR-04, PR-05, PR-17–PR-35)
    (a) **Regenerate one prompt per PLAN phase (23) from PLAN and REF v5, discarding the current set — recommended.**
    (b) Patch the existing 19 prompts in place.
    (c) Renumber PLAN to match the prompts.
12. **Does decision #31 (groups deferred) still stand?** Prompts P6, P7, P10, P13 and P15 build groups. (PR-23)
    (a) **Yes; the prompts drop groups and use `class_dimensions` and `tags` — recommended.**
    (b) No; REF adopts `groups` with a `kind` column and rewrites `class_dimensions`, announcement targets and report targets.
13. **How is a cover teacher stored?** (PR-24)
    (a) **`class_cover` date ranges plus `v_effective_teacher`, as in REF — recommended.**
    (b) `sessions.cover_teacher_id` per session (P7).
14. **What is the report rating taxonomy?** (PR-33)
    (a) **The `rating_scales`/`rating_levels` tables, as in REF — recommended.**
    (b) A fixed 4-tier enum (P15).
15. **Where is VAT configured?** (PR-29)
    (a) **Typed `centre_invoice_settings`, as in REF and #33 — recommended.**
    (b) A `centre_settings.finance` jsonb key (P12).
16. **When is a homework attempt counted?** (PR-27)
    (a) **At `start_homework`, as in REF — recommended.**
    (b) At submission.

**Product rulings**

17. **Who reads a safeguarding concern about the account owner?** (D-31) This is the open ruling at PLAN L632.
    (a) **A named "allegations contact" per account, a second person who isn't the owner, with the LADO route shown to the raiser — recommended.**
    (b) No in-app reader; the raiser is sent to the LADO (current behaviour).
    (c) All Aces support, under a support session.
18. **What may a pupil see about staff?** (D-06)
    (a) **Display name and avatar for staff who teach or cover one of their classes, through a dedicated view — recommended.**
    (b) Display name of any staff member at the centre.
    (c) Nothing (current REF).
19. **Which accent is the product's brand?** (D-28)
    (a) **Teal `#0F9D7F`, as both CLAUDE files say; record the prototype's indigo as a divergence — recommended.**
    (b) Indigo `#4F46E5`, as the prototype uses; amend CLAUDE.
20. **When is `klasio-marketing` wired, and is the existing repo the one?** (D-19)
    (a) **Phase 17, as RUN has it. The existing repo (`klayo-marketing`, July) becomes that repo after renaming; drop it from PLAN Phase 0 — recommended.**
    (b) Phase 0, as PLAN has it.
21. **What does a phase inventory record?** (D-21)
    (a) **What shipped. Where it differs from PLAN or REF, PLAN/REF stay authoritative and the difference becomes a divergence row or a doc edit — recommended.**
    (b) It overrides PLAN, as PNI L3 says now.
22. **Should MONO commit its `docs/`?** (D-14)
    (a) **Yes. Commit REF, PLAN, RUN, the regenerated prompts and the phase inventories, and remove `docs/` from `.gitignore` — recommended.**
    (b) Keep the docs local-only.
23. **Should the endpoint rule allow the two REF exceptions?** These are `PUT /v1/classes/:id/background` and the public cached `GET /v1/plans`. (D-25)
    (a) **Yes; name both in the rule, with their reasons — recommended.**
    (b) No; move both to PostgREST or RPCs.
24. **Where do the missing settings and the timesheet export writer live?** (D-32) This covers at-risk thresholds, the session-generation horizon, and the RPC that moves timesheet entries to `exported`.
    (a) **Typed columns: risk thresholds on a per-centre settings row read by `v_student_risk`, `horizon_weeks` on `centre_register_settings`, and an audited `export_timesheets(centre, period)` RPC that snapshots `exported_amount` — recommended.**
    (b) Thresholds in `centre_settings.grading_defaults` jsonb, which breaks #33.
25. **Should REF adopt any of these prompt proposals?** (PR-40)
    - `POST /v1/students` for a single student. **Recommended: no; use `student_claim_batches.source = 'single'`.**
    - An endpoint for accepting staff invitations. **Recommended: yes; add it to Part III — it mints a session.**
    - Under-13 consent by emailed magic link with a held PIN. **Recommended: no; keep consent on the claim page, per REF L256–258.**
    - An AAL2 requirement inside `is_superadmin()`. **Recommended: yes.**

### 7.1 Founder answers (9 December 2026)

The recommended default was chosen for every question **except Q8 and Q16**.

| Q | Answer | | Q | Answer |
|---|---|---|---|---|
| 1 | (a) Merge into one `klasio/CLAUDE.md` | | 14 | (a) `rating_scales` / `rating_levels` |
| 2 | (a) Memory-only access token; HttpOnly refresh cookie on the API | | 15 | (a) Typed `centre_invoice_settings` |
| 3 | (a) pgTAP for RLS, Vitest for the rest | | **16** | **(b) An attempt counts on submit — changes REF** |
| 4 | (a) Postgres-backed rate-limit store | | 17 | (a) Named allegations contact per account, plus the LADO route |
| 5 | (a) TOTP for every staff member | | 18 | (a) Pupils see their own teachers' (and cover teachers') name and avatar |
| 6 | (a) Audited reads for safeguarding and health; plain RLS for emergency contacts and consents | | 19 | (a) Teal `#0F9D7F` |
| 7 | (a) RPC-only writes | | 20 | (a) Phase 17; rename and reuse the existing repo |
| **8** | **(b) No message edits anywhere — changes REF** | | 21 | (a) The inventory records what shipped; PLAN/REF stay authoritative |
| 9 | (a) Keep `packages/ui` | | 22 | (a) Commit `docs/` in MONO |
| 10 | (a) `supabase/seed.sql` | | 23 | (a) Name both endpoint exceptions |
| 11 | (a) Regenerate 23 prompts from PLAN + REF v5 | | 24 | (a) Typed columns plus an audited `export_timesheets` RPC |
| 12 | (a) Groups stay deferred | | 25 | a: no `POST /v1/students` · b: add an invite-acceptance endpoint · c: consent stays on the claim page · d: `is_superadmin()` requires AAL2 |
| 13 | (a) `class_cover` date ranges | | | |

**What the two non-default answers change in §8:**
- **Q8:**
  - Drop `messages.edited_at`.
  - The `messages` UPDATE cell (REF L2306) becomes "— (immutable)".
  - Add a Phase 9 test that a message UPDATE is refused for every role.
  - The re-scan trigger and revisions table aren't needed.
- **Q16:**
  - `start_homework` (REF L2578, PLAN L290) stops incrementing `attempt_count`. `submit_homework` increments it instead.
  - `start_homework`'s "beyond `attempts_allowed`" check then compares submitted attempts.
  - REF §5 `submissions.attempt_count` (around L924) and PLAN L298's start-refused test need rewording to match.

### 7.2 Applied (9 December 2026, step 1 of 4)

The answers are now in REF, PLAN and RUN as decisions #64–#71. The line numbers cited elsewhere in this report describe the docs **before** these edits.
- **REF:** see its "v5 · December 2026 audit rulings" note.
- **PLAN:** the decisions table, Phases 0, 1, 3, 4, 6, 8, 9, 10 and 17, Open rulings (now none), a brand-colour divergence row, and the footer.
- **RUN:** A3, the B3 table, D4 `WEB_ORIGIN`, the stage C order, and the change log.

The consistency re-check is clean: 126 tables = 126 matrix rows, all on PLAN `Tables:` lines; 42 views; 45 endpoints; 85 RPCs; 17 helpers. Two rulings changed shape when written up:
- **Q24:** sessions are already bounded by the class's term (`classes.term_id`, schedule `effective_from`/`effective_to`), so REF now says so explicitly instead of gaining a `horizon_weeks` column. *(Superseded by plan decision #83: there are no terms; each schedule's required `effective_to` is the horizon.)*
- **Q18:** a pupil can't read staff through a `security_invoker` view, so the "dedicated view" is the SECURITY DEFINER function `my_staff()`. On 9 Dec the founder extended it to staff members of the pupil's own message threads (DSL observers stay unnamed), so it was renamed from `my_teachers()`.

**Step 2 (9 December 2026).** `docs/all-aces-monorepo-CLAUDE.md` is now the single merged standards file: the OneDrive CL-B's numbered engineering rules plus CL-C's security rules, with every §7.1 answer applied, in 19 sections. Two conflicts the audit hadn't listed were settled in it:
- Migration files keep the Supabase CLI's timestamped names, not `NNNN_`.
- `packages/db` holds types only; RUN D1 was aligned to match.

The OneDrive `CLAUDE.md` is superseded but hasn't been deleted.

**Step 3 (11 December 2026), in `../klasio`, uncommitted.** The founder chose to **keep the canonical docs in the prototype repo**, which supersedes Q22. So the monorepo's `docs/` stays git-ignored, and its CLAUDE.md §2 points agents at the prototype's `docs/`. What changed:
- `CLAUDE.md` replaced with the merged file; the stale `docs/Klayo-Data-Layer-Reference.md` deleted.
- `docs/PHASE-N-INVENTORY.md`, `supabase/tests/README.md` (now pgTAP), `packages/db/README.md` and `README.md` rewritten.
- The July product name replaced throughout; every external dependency pinned to its installed version; the lockfile regenerated.
- `GET /v1/health` and `GET /v1/version`.
- Env schemas use the runbook D4 names and fail fast outside development.
- The browser client never persists a session; the secret-key client reads `SUPABASE_SECRET_KEY`.
- `start` (tsx) and `db:types` scripts added.

Verified: typecheck, lint, Prettier and build all pass. The API answers `/v1/health` and `/v1/version` and 404s `/health`. A staging boot with no variables exits and names all 14 required variables.

Findings resolved: D-01, D-14 (partly, since docs stay in the prototype), D-22, API-01, API-02, API-03, API-04, API-06, DB-01 (script only), N-01 (monorepo).

New: `npm audit` reports 25 advisories (4 critical, all transitive). These were present before pinning, since the installed versions didn't change. The direct fixes are major upgrades (fastify 5, vite 8, zod 4), which are left for the Phase 0 prompt.

**Step 4 (11 December 2026), in progress.** `docs/prompts/` has an index and drafts of the Phase 0 and Phase 1 prompts for format review. To make them generatable from the docs, the UI tooling decisions were copied into the plan (#72–#81, with charts as an open ruling) and CLAUDE.md, and REF gained a column privilege on `students.pin_hash`. The founder then ruled on three sequencing gaps: Phase 1 stubs email and streams claim-slip PDFs until Phase 2, and the new table `rate_limit_counters` (REF §11, now 127 tables) is decision #14's store for public endpoints. **All 23 prompts were drafted the same day:** every reference table, endpoint, view and RPC is assigned to a phase prompt, and each prompt names everything its plan phase requires. The founder then ruled on malware scanning: ClamAV as a private Railway service (plan #82; REF `files` gains `scanning`, `quarantined` and `scanned_at`; runbook decision 17 and `SCANNER_URL`). Only the charts ruling remains open.

---

## 8. Proposed doc edits (not applied)

None of these has been applied. Edits marked *(after Qn)* depend on that answer, and they show the recommended default.

### 8.1 The merged `klasio/CLAUDE.md` (replaces CL-A; built from CL-B + CL-C — Q1)

1. **Authority table** (CL-B §2 L17, L20; CL-A L17):
   - Old: `` `docs/Klasio-Data-Layer-Reference.docx` (v2) | All 77 tables, columns, RLS matrix, endpoints, RPCs, derived views. ``
   - New: `` `docs/AllAces-Data-Layer-Reference.md` (v5) | All 125 tables, columns, RLS matrix, helpers, views, endpoints, RPCs. ``
   - Replace the `docs/SETUP-TODO.md` row with `` `docs/all-aces-setup-runbook.md` | Accounts, environments, provider config, env vars. ``
2. **Roles** (CL-B §1 L9):
   - Old: "Five roles — Superadmin, Account Owner, Centre Admin, Teacher, Student. **DSL … is a capability flag, not a role.**"
   - New: "Membership roles are `centre_admin`, `teacher` and `student`; a person may hold several. Superadmin is a platform claim. Account ownership is `accounts.owner_profile_id`, a field. DSL is `memberships.dsl_role` (`lead` or `deputy`), a capability. There is no Parent role."
3. **Frontend** (CL-B §8 L108–109):
   - `packages/db/src/schemas/` → `packages/shared/src/schemas/`
   - `packages/db/src/format/` → `packages/shared/src/format/`
4. **Repo tree and lookup** (CL-B §13 L150–181, L216, L240; *after Q9*):
   - Add `packages/ui/src/{components/, styles/tokens.css, styles/global.css, index.ts}`.
   - Change `components/ui/  Design-system primitives` → `components/  Shared composites (≥2 features)`.
   - Change "shared code lives in `shared` or `db`; a third package needs a written reason" → "`shared`, `db` and `ui`; a fourth package needs a written reason".
   - Drop "formatters" from `apps/web/src/lib/` (L160).
5. **Seeds** (CL-A L83/L197/L205; CL-B L120/L179/L234/L242; *after Q10*): `supabase/seed/` → `supabase/seed.sql`.
6. **Keys** (CL-B §10 L125, §14 L253): "service-role key/access" → "the Supabase secret key (`sb_secret_…`, `SUPABASE_SECRET_KEY`), held only by `apps/api`".
7. **Auth plugin** (CL-B §10 L124; *after Q2*): "auth (Bearer JWT → `request.user`)" → "auth (JWT verified against `SUPABASE_JWKS_URL`, algorithm pinned, `iss`/`aud`/`exp` checked)".
8. **Endpoint rule** (CL-B §10 L126; *after Q23*): append "…and two documented exceptions: `PUT /v1/classes/:id/background` (registry validation the database can't do) and the public, cached `GET /v1/plans`."
9. **Testing** (CL-B §12 L137; *after Q3*): "vitest everywhere; integration tests … (`npm run test:integration` …)" → "RLS and isolation in pgTAP (`supabase test db`); unit, RPC-behaviour and endpoint tests in Vitest; E2E smoke tests in Playwright."
10. **From CL-C:**
    - L61 "TOTP mandatory for `centre_admin` and for anyone holding a `dsl_role`" → "TOTP mandatory for every staff sign-in (decision #20)".
    - L143 "backed by Redis — not the in-memory default" → "backed by a Postgres store (decision #14) — not the in-memory default once there is more than one instance".
    - L116–117: `supabase.from('memberships').update({ dsl_role: … })` → `supabase.rpc('set_dsl_role', { p_membership: id, p_role: patch.dsl_role })`.
    - L43 and L107: reword to the Q6 answer.
11. **From CL-A:** remove `anthropic` (L130, L189); "Astro" → "Next.js" (L146); `pnpm` → `npm run` (L27, L100, L105); every old product name → "All Aces" throughout.

### 8.2 `docs/all-aces-development-plan.md`

12. **#5 (L19)** *(after Q3)*: "Vitest · integration suite against local Supabase with per-role clients · Playwright for E2E smoke" → "pgTAP (`supabase test db`) for RLS isolation · Vitest for unit, RPC and endpoint tests · Playwright for E2E smoke".
13. **Phase 0 CI bullet (L106)**: "CI: GitHub Actions — lint, typecheck, build on every PR" → "CI: GitHub Actions — lint, typecheck, build, `supabase start` + `db reset` + `test db`, Playwright smoke, on every PR (RUN D4)".
14. **Phase 0 marketing (L107)**: "Vercel projects wired (`klasio-web`, `klasio-marketing`)" → "Vercel project wired (`klasio-web`); `klasio-marketing` is created in Phase 17".
15. **Phase 0 folders (L109)** *(after Q9)*: "`components/ui/`" → "`packages/ui/src/components/`".
16. **Footer (L762)**: "…pre-Phase 0, prototype only; no monorepo, CI, or `/v1/health` exists yet." → "…Phase 0a scaffold in `klasio` (commit `24c881e`): workspaces, CI (typecheck/lint/build), `GET /health` stub; Phase 0 exit not yet met."
17. **Order and merges**: move #33 to sit between #32 and #34 (L50–51); merge Phase 10's two "Exit" lines (L383, L385).
18. **New divergence row** *(after Q19)*: `| Brand colour | DS.accent #4F46E5 (indigo) in shared.jsx; KIT CSS falls back to #5b21fb | #0F9D7F and its ramp in packages/ui tokens.css |`.
19. **Phase 1 tests (L136)**: add "a direct UPDATE or DELETE of a `memberships` row that would remove a centre's last admin or the owner's membership is refused, and role or DSL changes write `audit_log`".
20. **Phase 3 tests (L176)**: add "a teacher UPDATE of any `classes` column other than the background columns is refused".
21. **Phase 9 (L346)** *(after Q8)*: state the message-edit rule and the re-scan.
22. **Open rulings (L632)** *(after Q17)*: record the decision, then delete the row.

### 8.3 `docs/AllAces-Data-Layer-Reference.md`

23. **`classes` matrix row (L2250) and Part III L2397** *(after Q7)*: "teacher (own classes) — `cover_preset_id` / `cover_icon_id` only, written through `PUT /v1/classes/:id/background`" → "— (teachers have no UPDATE policy); the endpoint calls `set_class_background(class, preset, icon)`, SECURITY DEFINER, which checks centre_admin or class teacher and `writes_allowed()`". Add the RPC to Part III.
24. **`centres` (L2234) and `memberships` (L2236)** *(after Q7)*: name the guards. For example, a BEFORE UPDATE trigger rejecting changes to `code`/`previous_code*` outside `change_centre_code`; `memberships` UPDATE/DELETE "— (through `set_member_role` / `set_dsl_role` only)".
25. **`profiles` (L2235)** *(after Q18)*: add a pupil read path, e.g. `v_staff_directory` (`id`, `display_name`, `avatar_file_id`) under Part II → Tenancy.
26. **`messages` (L1406, L2306)** *(after Q8)*: define the edit window and add the revisions table or the UPDATE re-scan trigger.
27. **`set_active_term`**: make L349 and L2505 agree (Audited: yes or —).
28. **Part II helpers (L2058)**: add "Helpers live in the `private` schema (not exposed by the Data API, RUN B2) with `set search_path = ''`; policies call them schema-qualified."
29. **§8 `invoices`**: add `pdf_file_id uuid FK NULL → files.id, rendered by POST /v1/invoices/:id/pdf`.
30. **Q24 gaps**: typed risk thresholds, `centre_register_settings.horizon_weeks`, and an `export_timesheets` RPC (Audited: yes).
31. **If Q6 = (a) or (b)**: add the audited read RPCs to Part III and change the matching SELECT cells to "via `read_…()` only".

### 8.4 `docs/all-aces-setup-runbook.md`

32. Reorder stage C to C1, C2, C3, C4, C5, C6 (L184–229).
33. D4 L333: make the local API port match the code (`3000` in RUN vs `8787` in `env/index.ts:24`), one way or the other.

### 8.5 `../klasio/supabase/tests/README.md` (rewrite after Q3)

34. Line-level fixes:
    - L11: "the `klayo-dev` cloud project in development, or a local instance" → "the local Docker stack (`supabase start`)".
    - L15 and L177: use the Q3 command and a CI job that exists.
    - L45 `is_dsl=true` → `dsl_role='lead'`.
    - L56, L67, L104: `select('*')` → `select('id')`.
    - Replace the banners with nested `describe` blocks, and `// TODO` with `// TODO(owner): …`.
35. Extra-assertions table:
    - **Delete** the `ai_feedback` row (L167).
    - `student_health` (L162) → "centre_admin; DSL; teacher via `is_my_student()` only when `privacy_flag(centre,'teacher_reads_health')`; never in a support session".
    - Add rows for `consents`, `safeguarding_incidents` (raiser status-only; `restricted` → owner only, not countable), `centre_privacy_settings` (RPC-only), `platform_settings` (`v_platform_status` only), `files` (INSERT service-role only) and the `v_my_*` column gates.
    - Add fixture actors: superadmin with and without a support session, account owner, dual-role admin+teacher, covering teacher with dates, DSL lead and deputy.

### 8.6 `../klasio/packages/db/README.md`

36. L28 "CI will fail if they drift": keep it, but only once the CI drift check from DB-01 exists. Say where the browser and admin client factories live, matching RUN D1 L245 and the merged CLAUDE.md.

### 8.7 `../klasio/docs/PHASE-N-INVENTORY.md`

37. L3:
    - Old: "if the plan and the inventory conflict, the inventory wins"
    - New: "this records what shipped; where it differs from the plan or reference, those stay authoritative and the difference is added to the plan's divergence table or fixed in the doc"
    - Also `klayo-development-plan.md` → `all-aces-development-plan.md`, here and at L121.
38. L95: `supabase/seed/` → `supabase/seed.sql` *(after Q10)*.

### 8.8 Not docs, but blocking the doc fixes

39. `../klasio/.gitignore:21–22`: delete `docs/` *(after Q22)*. Then copy REF, PLAN and RUN from PROTO `docs/` into `klasio/docs/` (RUN D1 L256) and delete `docs/Klayo-Data-Layer-Reference.md`.

---

## 9. Couldn't verify

| Item | Why it wasn't verified |
|---|---|
| `supabase db reset` (Pass B) | Docker 29.6.1 is installed, but the daemon isn't running (`docker info` → "failed to connect to the docker API"). MONO has no migrations to apply anyway. **Not treated as a pass.** |
| Regenerating `types.gen.ts` and diffing it | Needs a running local stack, and there's no schema yet. The committed file is a hand-written placeholder (DB-01). |
| Per-table column, constraint, policy, function, view and trigger checks (Pass B) | No migrations exist, so there's nothing to compare with REF Part I or II. Per the build state (Phase 0a), the absence isn't a finding. |
| Whether the RUN A3 GitHub steps happened (org `klasio`, `tutorSystem` → `klasio-prototype`) | Remote state wasn't queried. PROTO `package.json` still points at `github.com/mxhmoodem/tutorSystem`. |
| Provider claims in the docs | Not re-checked against provider documentation. In particular: CL-C L195 (GitHub push protection on a private repo under the Team plan, next to CL-C L243's note that Advanced Security isn't included); the Supabase plan tier for the Send Email hook (RUN B2 L145); Resend and Railway limits. |
| The `.docx` copies of REF and PLAN in OneDrive and Downloads | Not converted (pandoc isn't installed). They're the 16 Jul versions, older than the canonical `.md` files, which were audited instead. |
| PROTO runtime behaviour | Not executed. Pass D's checks (feature folders, query keys, AppProvider globals, metrics in the UI, inline styles, PostHog, accessibility) apply to MONO `apps/web`, which has one route. PROTO is the behavioural spec and isn't bound by CLAUDE.md, so it was only grepped (AI, names, brand hexes). |
| MKT (`../klasio-marketing`) | Only its name and brand hexes were checked. |
| Prompt auditors' open items | • What "Part IV views" means in P18:L6/L10 (REF has no Part IV). <br>• The "Phase 5 seat assumptions" P16:L8 refers to (nothing matching in P5). <br>• Whether P17's suspended-account filter would also hide incidents from DSLs, which depends on how `is_dsl()` is written. <br>• Whether P8:L21's `set_config` guard can be bypassed through the Data API. <br>• Whether MathLive and KaTeX (P10) work under CL-C L166's CSP with no `unsafe-inline`. <br>• How P5's student session minting (`generateLink` + `verifyOtp`) would work under CL-C's cookie sessions. <br>• Whether REF intends column grants on `students` auth fields; it states none. |
| Line-number drift | Citations are to the working tree on 9 Dec 2026. PROTO HEAD is `a8c7a3c`; MONO HEAD is `24c881e`. The OneDrive files aren't under version control, so their line numbers may move if edited. |

---

## 10. Commands run (trimmed output)

Every command was read-only for both repos. Scratch copies of the OneDrive inputs and two node scripts lived in the session scratchpad, outside both repos.

```text
$ git status                              (PROTO)  → On branch main … nothing to commit, working tree clean
$ git log --oneline -10                   (MONO)   → 24c881e chore: initial monorepo scaffold
$ git status --ignored --short            (MONO)   → !! apps/web/dist/ · !! docs/ · !! node_modules/ · !! packages/*/dist/
$ git ls-files                            (MONO)   → 55 files (tree in §2.2); supabase/migrations/.gitkeep only

$ find ~/Documents ~/Downloads ~/Desktop ~/OneDrive -iname '*KLASIO_TODO*' -o -iname '*reconciliation*' -o -iname prompts …
  → OneDrive/Desktop/Klasio Dev Plan/{Prompts/klasio-phase-{0..18}-prompt.md, KLASIO TODO.md, CLAUDE.md, …}
  → Downloads/files (1)/klasio-phase-{0..18}-prompt.md (older), Downloads/reconciliation-2026-06-26.csv (unrelated)
  → no klasio-doc-reconciliation-fixes.md anywhere

$ md5sum  (prompt copies: OneDrive vs Downloads)
  → P0, P1, P2, P3, P4, P18 differ; P5–P17 identical
$ md5sum  (standards)
  → OneDrive packages README == MONO packages/db/README.md; OneDrive supabase README == MONO supabase/tests/README.md
  → CLAUDE: MONO ac8dd9…, OneDrive f45cc9…, PROTO docs/all-aces-monorepo-CLAUDE.md fb0012… (all different)

$ node consistency.mjs REF PLAN
  Part I tables: 125  matrix rows: 125  plan Tables-line tokens ⊇ all 125
  In Part I, not in matrix: []   In matrix, not in Part I: []   In Part I, not on any plan Tables line: []
  Ref endpoints: 42   Plan /v1 paths not in ref: [ '/v1/reports/*' ] (rename note, expected)   Ref paths not in plan: []
  Ref RPCs: 77        Ref RPCs not on plan RPCs lines: []
  Helpers ref: 17     not introduced on a plan RLS-helper line: []   plan helpers not in ref: []
$ comm (v_* names: REF Derived views vs PLAN) → 44 = 44, no differences

$ node coverage.mjs REF PLAN prompts/
  Total plan tables covered by some prompt: 79 / 125   (per-phase gaps in §5.1)

$ grep -nEi '\bai_|openai|anthropic|\bllm\b|\bgpt' (PROTO tracked, excl. design_extract) → supabase/README.md:115 only (“no ai_feedback table”)
$ grep … (MONO incl. ignored docs/) → CLAUDE.md:130,189 (anthropic); supabase/tests/README.md:167 (ai_feedback);
                                      docs/Klayo-Data-Layer-Reference.md:146,476,484,940,1010,1014,1099
$ grep -ci klayo (MONO tracked) → 21 files
$ grep -oiE '#[0-9a-f]{3,8}\b' (PROTO source) → 177 distinct hex literals; #4F46E5 = DS.accent (shared.jsx:36); #5B21FB ×6 in KIT CSS
$ grep -ohiE '#0F9D7F|#4F46E5|#5B21FB' (MKT src) → #5B21FB ×1

$ docker --version → Docker version 29.6.1 ;  docker info → failed to connect to the docker API (daemon not running)
$ supabase --version → 2.109.1 ;  pandoc --version → command not found ;  node --version → v22.19.0 ; npm --version → 10.9.3

$ npm run typecheck   (MONO) → @klayo/api, @klayo/web, @klayo/db, @klayo/shared: tsc --noEmit … exit 0
$ npm run lint        (MONO) → eslint . … no output, exit 0
$ git status --short  (MONO, after) → (clean)

Prompt auditors (three parallel read-only sub-agents, P0–P5, P6–P11, P12–P18): 32–37 tool calls each, no writes.
Their P0 citations were re-read before inclusion (e.g. P1:L82, P2:L46–50, P3:L21–31, P4:L27, P5:L24–32, P7:L16–18,
P8:L23/L35/L55, P9:L14, P10:L15, P12:L18–20, P14:L13/L26/L29, P15:L16, P16:L11, P17:L11–25, P18:L30).
```

---

## Acceptance criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | The only file created or changed is `docs/AUDIT-REPORT.md` | **PASS** | PROTO `git status --short` → `?? docs/AUDIT-REPORT.md`, nothing else. MONO `git status --short` → clean. The OneDrive and Downloads inputs were copied to the session scratchpad, outside both repos, and not modified. |
| 2 | All 19 known suspects have a verdict with evidence | **PASS** | §4. 19 rows: 11 Confirmed (1, 4, 5, 7, 8, 9, 10, 14, 16, 17, 19), 2 Partly (2, 13), 5 Refuted (3, 15; and 6, 11, 12, which are refuted in the docs but still true in code or prompts), and 1 confirmed absent and no longer referenced (18). Each cites a path and line. |
| 3 | Every prompt in `docs/prompts/` appears in the coverage matrix, and every plan phase appears | **PASS, with a caveat** | `docs/prompts/` doesn't exist in either repo. The 19 prompts were found on OneDrive and audited there. All 19, plus KIT, appear in §5.2. All 23 plan phases appear in §5.1, including the five with no dedicated prompt. |
| 4 | Every TODO bullet appears in the traceability section | **PASS** | §6 has 52 rows, one per bullet of `KLASIO TODO.md` (L9–L81). |
| 5 | Every finding has a severity, evidence and a named file to change | **PASS** | §3: 84 rows, each with Sev, Evidence and "File(s) to change". |
| 6 | No finding is speculative; anything unverified is in "Couldn't verify" | **PASS** | Each finding cites a line that was read. The sub-agents' P0 citations were re-read before inclusion (§10). Unverified items are in §9. |
| 7 | The clarifications list contains questions only | **PASS** | §7 has 25 questions, each with options and a recommended default, and no fixes. Fixes are in §8. |
