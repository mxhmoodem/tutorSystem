# Phase 1 — Tenancy + auth spine

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 1) and the data-layer reference v5. Both live in the prototype repo at `../tutorSystem/docs/`.

**Type:** horizontal foundations, **safeguarding-critical.** Every later policy builds on the helpers, patterns and fixture made here. A mistake here is a mistake in every table that follows.

**This phase runs in three parts: 1A database, 1B API, 1C web.** Finish one part, verify it, report, and **stop**. The founder commits each part before asking for the next. Don't start a part until the founder says so.

---

## 1. Read first

1. **`CLAUDE.md`** (this repo), all of it. §4, §9, §10, §11, §12 and §16 carry the rules this phase is mostly about.
2. **The plan**, `../tutorSystem/docs/all-aces-development-plan.md`:
   - **Phase 1**, the whole section;
   - locked decisions #2, #13–#17, #20–#22, #24, #25, #30, #32, #33, #35, #38, #39, #59, #61, #64–#67, #69, #71 and #72–#78;
   - the Definition of done.
3. **The reference**, `../tutorSystem/docs/AllAces-Data-Layer-Reference.md` (v5). Columns, constraints and policies come from here and are never invented:
   - Conventions, the whole section.
   - Part I §1 Tenancy & identity: every table from `accounts` to `account_lockouts`, and the notes between them.
   - Part I §11 Platform & operations: `centre_settings`, `centre_privacy_settings`, `audit_log`, `plans`, `subscriptions`, `trial_offers`, `feature_flags`, `platform_settings`, `support_sessions`, `rate_limit_counters`.
   - Part II: helper functions (including the `private` schema note); the canonical read and write patterns; teacher scope; cross-cutting invariants; the Tenancy and Platform views; and the policy-matrix row for **every** Phase 1 table.
   - Part III:
     - *Auth & onboarding*, and the **session model** note;
     - `GET /v1/plans` (Billing) and `POST /v1/student-claims/batches/:id/slips` (Bulk data);
     - the RPC rows named in §3.3 below, including *Audited reads*.
4. **This repo's guides:** `supabase/tests/README.md` (the fixture contract and extra assertions) and `packages/db/README.md` (query keys, `api.ts` / `hooks.ts`).
5. **Behavioural spec, the prototype** (`../tutorSystem/`). It defines how the UI behaves; where it disagrees with the plan or reference, those win.
   - `Auth.jsx`: login and signup.
   - `Onboarding.jsx`: setup checklist, invites, provisioning, claim slips, claim page, people and invites.
   - `Team.jsx` and `permissions.jsx`: multi-role.
   - `PublicPages.jsx`: maintenance screen.
   - `shared.jsx`: `NAV_CONFIG`, the sidebar, the centre switcher.
   - `Settings.jsx`: Settings → Centre.
   - `INVENTORY.md`: its sections on these screens.
   - `docs/UI-COMPONENT-INVENTORY.md` §2–§3: the ★ primitives and composites.
   - The plan's *Known prototype divergences* table: the prototype is wrong in those places; don't copy it.

Where this prompt disagrees with those documents, they win: stop and say so in your report.

---

## 2. Starting state

Run Step 0 and confirm **Phase 0 is complete**:
- `packages/ui` foundations, `Icon` and Storybook;
- the Vitest, pgTAP and Playwright runners;
- CI with the `ci` check, and `release.yml`;
- `GET /v1/health` and `GET /v1/version`;
- no migrations yet.

If Phase 0 isn't complete, stop and report what's missing.

---

## 3. Scope

Build exactly these, by these names. Every column, constraint, default and policy comes from the reference.

### 3.1 Tables (27)

| Group | Tables |
|---|---|
| Tenancy | `accounts`, `centres`, `profiles`, `memberships` |
| Students and welfare | `students`, `families`, `student_guardians`, `emergency_contacts`, `student_health`, `consents` |
| Onboarding | `invitations`, `student_claims`, `student_claim_batches`, `import_drafts`, `guardian_approvals` |
| Sign-in security | `auth_attempts`, `account_lockouts` |
| Settings | `centre_settings`, `centre_privacy_settings`, `platform_settings` (one seeded row) |
| Platform | `audit_log`, `plans`, `subscriptions`, `trial_offers`, `support_sessions`, `feature_flags`, `rate_limit_counters` |

**Column notes:**
- `plans` has its **full column set** from day one (plan Phase 1). Stripe ids and amounts come in Phase 13.
- `accounts.allegations_contact_profile_id` comes in Phase 10, and `profiles.avatar_file_id` in Phase 2, each by `ALTER`. Don't add them now.

**Column privileges** (decision #67; CLAUDE.md §9 "revoke default grants"):
- `authenticated` gets no UPDATE on `accounts.owner_profile_id`, `accounts.status`, `accounts.kind`, or `centres.code` / `previous_code` / `previous_code_until` / `code_changed_at`.
- `authenticated` gets no SELECT or UPDATE on `students.pin_hash`.
- `memberships` has no INSERT, UPDATE or DELETE policy for any role.

### 3.2 Helpers (15, in the `private` schema)

`auth_uid`, `is_superadmin` (AAL2 only, #71), `auth_centre_ids`, `auth_account_ids` (an array), `has_role`, `is_account_owner`, `is_dsl`, `is_my_student`, `owns_profile`, `in_support_session`, `privacy_flag`, `plan_capability`, `plan_limit`, `flag_enabled`, `writes_allowed`.

- Each is `SECURITY DEFINER`, with `search_path = ''`, fully qualified names, and the §6 one-line "why" comment.
- **`is_my_student()` can't be complete yet:** `classes`, `enrolments` and `class_cover` arrive in Phase 3. Ship it returning `false`, with a `// Ref:` comment saying Phase 3 replaces it.
- `report_perm()` and `resource_can_open()` belong to Phases 8b and 12c.

### 3.3 RPCs (11)

The rows in reference Part III:
- `provision_account`, `create_centre`, `change_centre_code`, `invite_member`, `set_member_role`, `set_dsl_role`, `transfer_ownership`;
- `update_privacy_settings`, `update_feature_flag`, `update_trial_offer`;
- `read_student_health` (an audited read, #66).

Rules:
- Each tenant-writing RPC calls `writes_allowed()` first.
- Each one the reference marks audited writes `audit_log` in the same transaction, with `actor_role`, `ip` and `support_session_id`. Decide how `ip` reaches a client-called RPC (for example, PostgREST's `request.headers`), and record it in Decisions.

### 3.4 Triggers

Every trigger the reference names for these tables, including:
- the `students.auth_method` under-13 guard, where **a null `dob` counts as under-13** (plan divergence row "Under-13");
- `audit_log` and `auth_attempts` are append-only;
- `provision_account` and `create_centre` create each centre's `centre_settings` and `centre_privacy_settings` rows.

### 3.5 Views (4)

`v_platform_status`, `v_account_flags`, `v_my_student_record`, `v_suspicious_activity`. Each is `security_invoker = true` and documented in its migration header.

### 3.6 Endpoints (15)

The reference Part III rows:
- `GET /v1/plans` (CORS also allows `MARKETING_ORIGIN`, on this route only)
- `POST /v1/auth/signup`
- `POST /v1/invites`, `POST /v1/invites/:id/resend`, `POST /v1/invites/:token/accept`
- `POST /v1/auth/refresh`, `POST /v1/auth/logout`
- `POST /v1/auth/staff/login`, `POST /v1/auth/staff/mfa/verify`
- `POST /v1/auth/student/login`, `POST /v1/auth/student/credential`, `POST /v1/auth/student/claim`
- `POST /v1/auth/guardian-approvals`, `POST /v1/auth/guardian-approvals/:token/confirm`
- `POST /v1/student-claims/batches/:id/slips`

### 3.7 Screens

From plan Phase 1 "UI":
- signup (centre or solo), the maintenance screen and the read-only banner;
- staff login with TOTP, TOTP enrolment, and student login;
- the multi-role view switch, the multi-centre switcher, and multi-role Team management;
- the claim-slip print flow and the public claim page;
- the People & invites tracker;
- the per-centre setup checklist;
- the change-centre-code dialog;
- placeholder dashboards per role.

---

## 4. Sequencing notes

The plan orders the phases this way, and Phase 1 needs two things that arrive later. Here's how to handle each one, plus where rate limits live. **The founder ruled on these on 11 December 2026** (plan Phase 1, "Sequencing with Phase 2", and decision #14).

1. **Email** (the outbox arrives in Phase 2).
   - Invitations and guardian approvals create their rows and tokens, then call one `enqueueEmail(templateKey, recipientId, data)` in `apps/api/src/services/email.ts`.
   - In Phase 1 it stores nothing. In development it logs the template key and the link to the console. Anywhere else it throws `email_not_configured`, so staging never silently drops mail.
   - Phase 2 replaces its body with the outbox insert.
   - The People & invites tracker offers **Copy invite link** in development only.
2. **Claim-slip PDFs** (the files pipeline arrives in Phase 2).
   - `POST /v1/student-claims/batches/:id/slips` renders the PDF and streams it in the response, storing nothing.
   - Phase 2 moves it onto the files pipeline (category `claim_slips`).
   - Choosing a PDF renderer is a new dependency: justify it in Decisions.
3. **Rate limiting.**
   - The sign-in endpoints rate-limit through `auth_attempts` and `account_lockouts`, as the reference defines.
   - Every other rate-limited public endpoint (signup, claim, guardian approval, invite acceptance) uses `@fastify/rate-limit` with a custom store over `rate_limit_counters` (decision #14). The API increments it with the secret key in one `INSERT … ON CONFLICT DO UPDATE`.
   - A `pg_cron` job deletes windows older than 24 hours. Enable `pg_cron` in a migration, never by hand.
4. **Tests that need later tables** wait for those phases:
   - cover dates: Phase 3;
   - another teacher's results and submissions: Phases 6 and 8;
   - safeguarding files in a support session: Phase 2;
   - incidents, conversations, messages and flags: Phases 9–10;
   - `raise_concern` and message sends under read-only: Phases 9–10.

   Phase 1 tests every table it creates.

---

## 5. Out of scope

- Every table outside §3.1. `files`, the email outbox and the worker come in Phase 2; classes in Phase 3.
- The superadmin console (Phase 14; Phase 1 creates `support_sessions` but nothing opens one).
- Billing, Stripe, plan codes and the Pricing page (Phase 13).
- Any primitive the Phase 1 screens don't need (#75).
- Charts: an open ruling in the plan.

---

## 6. Part 1A — Database

Follow the vertical-slice order: migrations → RLS → triggers and RPCs → views → typegen → seeds → pgTAP tests.

1. **Migrations.**
   - Create them with `supabase migration new <short_name>`, split by dependency.
   - Each table's RLS goes in the same file as the table, and the helpers in a migration before the first policy.
   - Close the `students` → `families` → `student_guardians` → `students` foreign-key cycle with an `ALTER` at the end of the slice.
   - Every migration has a header: phase, purpose and reference section.
2. **Policies.**
   - Separate select, insert, update and delete policies, one set per matrix row, each with its §6 intent comment.
   - Use the canonical read pattern (`in_support_session()`) and write pattern (`writes_allowed()`) everywhere they apply.
   - Teacher scope is `is_my_student()` (the stub).
   - `student_health` has **no SELECT policy at all**: `read_student_health()` is the only way in.
   - `platform_settings` is readable by everyone else only through `v_platform_status`.
3. **Triggers, RPCs and views,** as §3.3–§3.5.
4. **`supabase/config.toml`:** local auth set as runbook B2 describes.
   - Sign-ups off; email and password the only provider.
   - TOTP MFA enabled.
   - Turnstile CAPTCHA with Cloudflare's always-pass test secret.
   - The local mail catcher; the site URL `http://localhost:5173`.
   - The exposed schemas are `public` and `graphql_public`. `private` is never exposed.
5. **Typegen:** `npm run db:types`.
6. **`supabase/seed.sql`** (synthetic only, stable ids; names in the style of the prototype's mocks):
   - one centre account with **two centres**, and every actor the tests README fixture lists;
   - one solo account;
   - the `starter` centre plan and the `solo_free` plan, both with their full columns;
   - one `trial_offers` row per audience, the `platform_settings` row (sign-ups on), and one feature flag.

   Seeded passwords are for local use only. Staff still enrol TOTP: **there is no MFA bypass, not even locally.**
7. **pgTAP:**
   - the shared fixture first, then one test file per table, as the tests README describes;
   - cover every cell of each table's matrix row, plus the plan's Phase 1 tests that these tables can support:
     - multi-role;
     - the ownership invariants;
     - restricted writes;
     - the audited health read;
     - a superadmin with and without a support session, and on AAL1;
     - the platform switches (`writes_allowed()` under maintenance, read-only, suspension);
     - flags;
     - centre-code grace;
     - the derived setup checklist.

**Checkpoint 1A** — `supabase db reset` clean, `supabase test db` green, `npm run db:types` with no drift. Report, then stop.

---

## 7. Part 1B — API

1. **Plugins** (CLAUDE.md §10):
   - CORS from `WEB_ORIGIN`, with `MARKETING_ORIGIN` on `GET /v1/plans` only;
   - `@fastify/helmet`;
   - rate limiting, as §4 item 3;
   - the auth plugin: JWKS-verified, algorithm pinned, `iss`, `aud` and `exp` checked, producing `request.user` with memberships;
   - the error envelope for every error and for 404;
   - request-id logging;
   - Sentry, env-gated, with no PII;
   - `trustProxy` set for Railway.
2. **Session model** (#64; CLAUDE.md §11):
   - The login, MFA, student-login and invite-acceptance endpoints return the access token in the body and set the refresh token as a `__Host-` cookie.
   - `POST /v1/auth/refresh` rotates it with reuse detection. `POST /v1/auth/logout` revokes the family, or every session with `everywhere`.
   - Cookie endpoints check `Origin` against the allow-list.
   - Rotate on login, and invalidate every session on a password or MFA change.
3. **Endpoints** (§3.6). Each one:
   - validates body, params and query with `.strict()` zod schemas from `packages/shared/src/schemas/`;
   - states its authorization check, and runs a tenant check before any secret-key call;
   - calls `writes_allowed()` first on tenant writes;
   - verifies Turnstile on its own public endpoints, and passes the token through to Supabase Auth on staff login;
   - writes `auth_attempts` and checks `account_lockouts` before calling Supabase Auth;
   - returns identical responses and timing for an unknown user and a wrong credential.
4. **Specific endpoint rules:**
   - **Staff sign-in is password then TOTP, both through the API.** The browser never calls `signInWithPassword`.
   - **Student sign-in** resolves `centres.code`, or `previous_code` within its grace and `code_changed` after it. It checks the PIN against `pin_hash`, or the password through Supabase Auth, then mints a session with the Auth admin API. Record the minting mechanism in Decisions.
   - **Synthetic student emails** are `<random id>@students.klasio.com`: unique by construction, never built from a slug.
   - **Signup** is one transaction through `provision_account`. It's refused when sign-ups are off, idempotent on email, preselects `?plan=<code>` only when that plan is offered, and stamps the audience's trial offer.
5. **Vitest tests:**
   - every endpoint: auth missing or invalid, the validation-failure shape, the happy path, a tenant mismatch;
   - lockout: N failures lock, the lock expires, success after expiry;
   - refresh rotation and replay revocation;
   - identical failure responses;
   - signup is all-or-nothing.

**Checkpoint 1B** — every 1A check still green, plus `npm run test` green. Report, then stop.

---

## 8. Part 1C — Web

1. **Sentry**, env-gated.
2. **`AppProvider`** with exactly the seven globals (CLAUDE.md §8). The access token lives in memory only, and a page load calls `POST /v1/auth/refresh`. Hand the token to supabase-js (for example, its `accessToken` option) and to Realtime. Record the mechanism in Decisions.
3. **CSP:** add the Supabase project origins to `connect-src` in `vercel.json`.
4. **Navigation:**
   - `NAV_CONFIG` with stable page ids taken from the prototype;
   - `navParentId` and `buildCrumbs`;
   - the sidebar, top bar and centre switcher (inventory §3 composites).
5. **Primitives:** the ★ core set these screens need (inventory §2). Each one meets the §6 checklist and gets its stories.
6. **Screens** (§3.7):
   - Each is a thin route over `features/<domain>/`, with data through `api.ts` and `hooks.ts` and query keys per `packages/db/README.md`.
   - Fetching components split into a container and a view (#74).
   - Every surface handles loading, empty and error states.
   - The maintenance screen and read-only banner read `v_platform_status`. The setup checklist derives its completion. The change-code dialog shows the unclaimed-slip count and a reprint link.
7. **Tests:**
   - behaviour tests for interactive components;
   - Playwright smoke tests: sign in as each seeded role, computing TOTP codes from the enrolment secret in test setup; see that role's placeholder dashboard; a dual-role user switches views; the maintenance screen appears when maintenance is on.

**Checkpoint 1C** — the phase's definition of done below. Report.

---

## 9. Definition of done

**The plan's Phase 1 exit:**
- A new centre admin signs up and enrols TOTP unaided.
- Staff TOTP login works.
- Student PIN and password login work.
- Repeated failures lock an identifier.
- One profile in two centres sees the correct data for each.
- A dual-role user switches views at one centre.
- Ownership transfer grants a membership and repoints one field, in a single transaction.
- The RLS harness is green.

**The plan's Definition of done:**
- `npm run lint && npm run typecheck && npm run test` green.
- `supabase db reset` clean, and `supabase test db` green with Account A vs B cases for every table.
- Every audited RPC and audited read has its audit assertion.
- No mocks in `apps/web`, apart from stories (#74).
- The mapped screens work against real data on a preview deploy.
- Seeds updated.
- `docs/PHASE-1-INVENTORY.md` written.

---

## 10. Report (at each checkpoint)

Follow CLAUDE.md §3.9:
- the paths you changed;
- the commands you ran, with their output;
- deviations and why;
- a Decisions block: `ip` capture, student session minting, the supabase-js token hand-off, the PDF renderer, and anything ambiguous;
- the §4 items still open;
- the suggested commit message for that part, as text.
