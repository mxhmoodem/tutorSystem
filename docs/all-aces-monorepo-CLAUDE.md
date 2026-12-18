# CLAUDE.md — All Aces

All Aces was previously called Klasio (and Klayo).

All Aces is a multi-tenant platform for UK tuition centres and private tutors. It holds **children's personal data**, **safeguarding records** and **health records**. Every rule below exists because getting it wrong harms a child or breaches UK GDPR, not because it fails a lint check.

This file governs **how** code is written. The documents in §2 govern **what** is built. If this file and those documents disagree, stop and raise it in your report's Decisions block. Never pick one silently.

---

## 1. What this project is

- Student and staff management, scheduling, registers and timesheets, homework, ledger-only invoicing, communications, safeguarding, and written student reports.
- **Roles.**
  - **Membership roles** are `centre_admin`, `teacher` and `student`. One person may hold several, with one `memberships` row each.
  - **Superadmin** is a platform claim, not a membership.
  - **Account ownership** is a field (`accounts.owner_profile_id`), not a role.
  - **DSL** is a capability on a membership (`dsl_role` = `lead` | `deputy`).
  - **There is no Parent role.** Guardians are data rows and email recipients only.
- **No AI anywhere** (plan #12). Marking is deterministic comparison against teacher-authored answers. Flagging is rule-based pattern matching. The homework PDF import is rule-based extraction.
- **Stack:**

  | Layer    | Choice                                                                 |
  | -------- | ---------------------------------------------------------------------- |
  | Database | Supabase (Postgres + RLS) in `eu-west-2`                               |
  | Web      | React + TypeScript + Vite on Vercel (`app.klasio.com`)                 |
  | API      | Fastify on Railway EU West (`api.klasio.com`)                          |
  | Files    | Cloudflare R2, EU jurisdiction                                         |
  | Email    | Resend, through the outbox                                             |
  | Billing  | Stripe, test mode until the legal entity exists (plan #10); live by M2 |
  | Errors   | Sentry, EU region                                                      |

  The marketing site is a separate Next.js repo (`klasio-marketing`, Phase 17).

- **Brand:** accent `#0F9D7F`. Plus Jakarta Sans for headings, Inter for body text, JetBrains Mono for figures.

There are three data surfaces, and choosing between them is a security decision:

| Work                                                                                       | Surface                                                     |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Plain CRUD                                                                                 | Supabase client (PostgREST), authorised **entirely by RLS** |
| Multi-table transactions, column-restricted or invariant-guarded writes, audited reads     | Postgres RPCs                                               |
| Anything touching a secret, minting a session, or needing validation the database can't do | A Railway endpoint. Never the browser                       |

---

## 2. Authoritative documents

The reference, plan, runbook and phase prompts live in the **prototype repo's `docs/`**, not in this repo. That repo is `klasio-prototype`, checked out beside this one (locally `../tutorSystem/docs/`). Read them there. Phase inventories live in this repo's `docs/`.

| Document                                                               | Authority over                                                                                                                                     |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/AllAces-Data-Layer-Reference.md` (prototype repo; v5, 127 tables) | Tables, columns, RLS policies, helpers, views, RPCs, endpoints. **Never invent schema.** If something isn't there, propose it in your report first |
| `docs/all-aces-development-plan.md` (prototype repo)                     | Phase order, slice contents, locked decisions (#1–#71), definition of done, known prototype divergences                                            |
| `docs/all-aces-setup-runbook.md` (prototype repo)                        | Accounts, environments, provider configuration, environment variable names                                                                         |
| `docs/prompts/` (prototype repo)                                       | One build prompt per plan phase, generated from the plan and the reference. Where a prompt disagrees with them, they win                           |
| `docs/PHASE-<N>-INVENTORY.md` (this repo)                              | What each completed phase actually shipped. A **record**, not an authority: a difference from the plan becomes a divergence row or a doc fix       |
| `docs/UI-COMPONENT-INVENTORY.md` (prototype repo)                      | Which primitives, composites and feature components to build, where each prototype component goes, and the per-component checklist                 |
| `supabase/tests/README.md`                                             | How to add isolation-suite cases                                                                                                                   |
| `packages/db/README.md`                                                | Query keys and data-fetching conventions                                                                                                           |

The documents win over the prototype (`klasio-prototype`), which defines expected **UI behaviour** only. Where the prototype disagrees, the gap belongs in the plan's "Known prototype divergences" table and is never copied into production code. Don't infer the schema from the prototype. Before writing a migration, a policy or an endpoint, read the relevant plan slice and reference tables.

---

## 3. Workflow (every run)

1. **Step 0 first.** Inventory the relevant part of the repo, read-only, and state what exists with file paths.
2. **Extend, don't rebuild.** No forked copies, no parallel implementations, and no new page id without a justification in your report.
3. **Vertical-slice order:** migration → RLS policies → triggers and RPCs → views → typegen (`npm run db:types`) → seeds → API endpoints → tests → UI.
4. **Never write to git.**
   - Forbidden: `git add`, `commit`, `push`, `checkout`/`switch`, branch creation, `merge`, `rebase`, `stash`, `reset`, `tag`, and `gh pr create`.
   - Read-only git (`status`, `diff`, `log`, `show`) is fine.
   - The founder owns the history; you own the working tree. If a task seems to need a commit, finish the files and say so.
5. **One slice per working tree.** The founder then commits it as one conventional commit (`feat:`, `fix:`, `chore:`, `test:`, `db:`). No drive-by refactors. End your report with the commit message you'd suggest, as text, never as an action.
6. **No new dependency** without saying why an existing one can't do the job. Check the package is real (age, download count, maintainers), because hallucinated names get registered by attackers. Pin exactly (no `^` or `~`), and record it in the phase inventory.
7. **Never write a secret** anywhere in the repo.
8. **If a spec is ambiguous,** pick the safest reading, implement it, and list the question in a **Decisions** block. Don't stop mid-run to ask.
9. **Finish every run with:**
   - what changed (paths);
   - the commands you ran, with output;
   - deviations and why;
   - the Decisions block;
   - the suggested commit message.
10. **After each slice, run a separate security pass over the diff:** OWASP Top 10 plus this file. It catches far more when it's the only thing being done. A deferred security control is stated in the report and added to Phase 16, never left silent.

---

## 4. Non-negotiables

Break any of these and the change is wrong, however well it works.

1. **Derive, don't store.** Metrics, statuses and lifecycle states are computed in `v_*` views. The only exceptions are the documented ones: business designations such as `terms.is_active`, and snapshots. The UI and API never recompute a metric that has a view.
2. **RLS ships with the table.** Every table has RLS enabled and separate per-operation policies **in the same migration file**, plus isolation tests. A table without policies is a data breach, not a TODO.
3. **Tenant scope comes from the session** (`auth_centre_ids()`, `auth_account_ids()`, `auth_uid()`). Never from a request body, query string, header or client-supplied id.
4. **Safeguarding is architecture.**
   - Flag scanning and DSL observation are triggers below the API.
   - Safeguarding records are append-only and tombstoned, never hard-deleted. That holds under erasure too: erasure anonymises the profile and keeps the record.
   - Messages are immutable (#65).
5. **Special-category data.**
   - Safeguarding, health, emergency contacts and consents are never plan-gated, never readable in a support session, and never written to logs or analytics.
   - Health records and safeguarding incidents and notes are read **only through their audited RPCs** (#66).
6. **The Supabase secret key** (`sb_secret_…`) exists only in `apps/api`. Never in `apps/web`, a Vercel variable, a test fixture or a commit.
7. **Money is resolved server-side.**
   - Prices, plan codes and entitlements are resolved on the server; nothing about billing is trusted from the client.
   - The platform is ledger-only: payments are recorded facts, and no funds move through it.
   - Capability checks use `plan_capability()` and `plan_limit()`. Nothing compares a plan code (#25).
8. **Multi-role is real.** Never assume one role per user. Role checks are `EXISTS` over membership rows.
9. **Every audited RPC writes `audit_log` in the same transaction,** carrying `actor_role`, `ip` and `support_session_id`. If the reference marks an RPC audited and it writes no row, it's unfinished.
10. **No AI, no parent role.** No model calls, AI dependencies, AI-flavoured copy, or guardian logins or dashboards.

---

## 5. TypeScript

- `strict: true` and `noUncheckedIndexedAccess: true`. **No `any`** on exported surfaces; use `unknown` plus narrowing at boundaries.
- All external data (API responses, env, webhook payloads, CSV rows) is zod-parsed at the boundary. Internal code trusts parsed types.
- Naming:
  - values and functions: `camelCase`
  - types and components: `PascalCase`
  - true constants: `SCREAMING_SNAKE`
  - module files: `kebab-case.ts`
  - component files: `PascalCase.tsx`
- Prefer `import type`. No default exports, except route or page components where the router requires them.
- Throw typed errors server-side. The error envelope `{ error: { code, message, details? } }` is the only error shape that crosses the wire.
- One barrel per package (`packages/*/src/index.ts`), and none inside app feature folders.

---

## 6. Comments and documentation

The rule: **code says what, comments say why.** A comment earns its place only when a reader who knows TypeScript or SQL still couldn't work out the reason from the code. If the answer is in the code, delete the comment. If the code needs a comment to be readable, rename things first.

**Required comments.** A reviewer should block when one of these is missing:

- Any `security definer` function: one line saying why RLS must be bypassed and what the first-line auth check guards.
- Any rule that comes from the reference docs rather than the code. Cite it: `// Ref: Data-Layer §4 — attendance marks are immutable once the register is submitted`.
- Anything to do with safeguarding, audit or retention, tagged `// SAFEGUARDING:` or `// AUDIT:` and explaining the obligation being met. The tag also marks code that must not be "simplified" later.
- Deliberate departures from this file, tagged `// DEVIATION:` with the reason, and mirrored in the run's Decisions block.
- Non-obvious mechanics: regex, timezone or date arithmetic, ordering- or lock-sensitive code (`FOR UPDATE SKIP LOCKED`), idempotency logic, anything relying on trigger order.
- A zod constraint that encodes a product or legal rule rather than a format, e.g. `// GDPR: guardian email is optional — a student record must be creatable without one`.
- Every `@ts-expect-error`, with its reason on the same line. Never use `@ts-ignore`.

**Comments that aren't allowed:**

- Comments that restate the code.
- Commented-out code, in any file.
- Banner or divider comments, ASCII art, and author or date header blocks.
- JSDoc that only repeats the type signature.
- A bare `TODO` or `FIXME`. Write `// TODO(mahmood): <what, and the condition that unblocks it>`, or don't write it.
- Comments that apologise for or argue with these standards.

**Form:**

- Put `//` above the line it describes, not trailing. Short annotations on enum members or constant tables are the exception.
- Sentence case, present tense, British spelling, one or two lines. Anything longer belongs in a doc, referenced by path.
- JSDoc only on exported surfaces of `packages/*`: a one-line summary, plus `@throws` for typed errors.
- Use only the fixed tags: `TODO(owner):`, `DEVIATION:`, `SAFEGUARDING:`, `AUDIT:`, `PERF:`, `Ref:`.
- **SQL:**
  - The migration header (phase, purpose, reference section) is mandatory.
  - Each RLS policy gets a one-line intent comment naming the matrix row it mirrors.
  - Each `v_*` view states the metric it serves and which surfaces read it.
  - Each trigger states what it derives and why it sits below the API.
- **CSS:** comment only browser workarounds and non-obvious layout decisions.
- **Tests:** the `describe`/`it` names are the explanation.

A comment changes in the same commit as the code it describes. A stale comment is a bug.

---

## 7. Styling — pure CSS (no Tailwind, no CSS-in-JS)

- **Tokens are the only source of visual truth.** `packages/ui/src/styles/tokens.css` defines every CSS custom property:
  - brand accent `--accent: #0F9D7F` and its ramp (`--accent-50…900`);
  - role colours;
  - status tones (bg and fg pairs);
  - surfaces (`--bg`, `--card`, `--border-hairline`) and text (`--text-1/2/3`);
  - radius, shadows, and the spacing scale (`--s-1: 4px` … `--s-8: 48px`);
  - font stacks.
- `packages/ui/src/styles/global.css` holds the reset, base typography, the focus-visible ring and the selection colour. Import it once per app.
- Component styles are co-located CSS Modules (`Component.module.css`, camelCase class names).
- **No raw hex outside `tokens.css`** (lint-enforced). The one recorded exception is the eight class-cover palettes in `packages/shared/src/class-covers/palettes.ts`, which are content colours, each AA-tested (#63).
- **No inline `style={{}}`** except to pass dynamic values through custom properties (`style={{ '--w': pct }}`), and the runtime styles **Motion** writes where CSS can't do the animation (#79).
- **Components are built on React Aria Components** (#73), the accessibility layer under every interactive primitive. shadcn/ui, Origin UI, Aceternity UI, Magic UI and HeroUI are design sources only: rebuild on React Aria and restyle as a CSS Module. Never install Tailwind, Radix, or a component library that brings its own styles. `@mantine/hooks` is the one Mantine package allowed.
- **Icons only through `Icon`** from `packages/ui` (`lucide-react` inside, #78). Never import Lucide directly.
- **Dates and times** use React Aria's date and time fields with the locale fixed to `en-GB` (#76).
- **Animation is CSS first** (transitions, keyframes, React Aria's `data-entering` / `data-exiting`). Use Motion only for layout, shared-element and gesture animations (#79).
- The accent is runtime-swappable (`setAccent(hex)` rewrites the ramp for per-centre branding). Never cache a resolved colour in JS.
- Layout uses flex or grid with `gap`; no floats. Desktop-first is fine, but the app must be usable at 1024px and sane at 768px.
- Fonts are self-hosted via `@fontsource-variable`. No runtime font-CDN requests.
- Visual language: hairline borders over heavy shadows, generous whitespace, pill statuses, the mono font for numeric figures, and 18px icons at a 1.75 stroke.
- **Accessibility floor:**
  - visible focus everywhere;
  - modals focus-trapped with Esc to close;
  - every form control labelled;
  - toggles and segmented controls keyboard-operable;
  - contrast of at least 4.5:1 for text tokens;
  - works under browser zoom;
  - every animation honours `prefers-reduced-motion`.

---

## 8. Web app (`apps/web`)

**Architecture**

- **Server state is never global state.** Use TanStack Query for everything from the database or API, with query keys `[domain, scope?, id?, params?]` as set out in `packages/db/README.md`.
- **Exactly seven globals live in `AppProvider`:** session/user, memberships, activeRole, activeCentre, activeTerm, featureFlags and accent/branding. An eighth needs a written justification.
  - `activeRole` is a membership role (`centre_admin`, `teacher`, `student`), or `superadmin` in the owner console.
  - Ownership isn't a role. Owner-only surfaces compare `accounts.owner_profile_id` with the session user.
- `packages/ui` components are presentation-only: props in, events out, no fetching. Data wiring lives in `apps/web/src/features/<domain>/`.
- A feature component that fetches splits into a **container**, which calls the hook, and a props-only **view**. Stories render the view (#74).
- Build the ★ core primitives first (`docs/UI-COMPONENT-INVENTORY.md` §2, in the prototype repo), then each remaining primitive when the slice that needs it arrives (#75). Each one meets the inventory's §6 checklist: typed props, a CSS Module on tokens, stories, behaviour tests, axe-clean, and exported from the barrel.
- Report comments use **Tiptap** (bold, italic, bullet list, link — #77); its HTML is sanitised as below.
- Navigation renders from `NAV_CONFIG`. Page ids are stable (`<parent>` or `<parent>:<section>`). Use `navParentId` and `buildCrumbs`, and never parse ids ad hoc.
- **The UI never computes metrics.** If a number is shown, it comes from a `v_*` view or a view-backed hook. If no view exists, the schema change comes first.
- Forms use react-hook-form with zod resolvers. Schemas come from `packages/shared/src/schemas/`.
- Dates and money go only through `packages/shared/src/format/` (`Europe/London`-aware; `formatGBP`). Never call `toLocaleDateString` inline.
- Every data surface handles loading, empty and error states. Mutation-error toasts are wired centrally in the QueryClient.
- **Pupils read staff only through `my_staff()`** (#69). Never fetch a `profiles` row for a pupil's screen.

**Security**

- **Session tokens (#64):** the web app holds the access token **in memory only** and hands it to supabase-js. Never in `localStorage` or `sessionStorage`, because any XSS reads those. A page reload calls `POST /v1/auth/refresh`. See §11.
- `dangerouslySetInnerHTML` requires DOMPurify at the call site, with no exceptions. Teacher comments on student reports are the live case, rendered in more than one place. Sanitise rich text on the server as well, before it's stored.
- Never interpolate user input into `href` (this blocks `javascript:` URLs), `src` or a style value.
- Security headers go in the Vercel configuration, not per page:
  - CSP with nonces, and no `unsafe-inline` or `unsafe-eval`;
  - HSTS;
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy`, `Permissions-Policy` and `frame-ancestors`.
- Anything in the browser bundle is public. Only these belong there: the Supabase publishable key (`sb_publishable_…`), the Turnstile site key, the API base URL and the Sentry DSN.
- Use Subresource Integrity on any third-party script, and prefer not to add one at all. Put `rel="noopener noreferrer"` on every `target="_blank"`.
- The not-found page is a catch-all route inside the SPA.

---

## 9. Database and RLS (`supabase/`)

**Migrations**

- Create each one with `supabase migration new <short_name>`, which writes `supabase/migrations/<timestamp>_<short_name>.sql`. Keep the CLI's name.
- Every migration carries a header comment: phase, purpose and reference section.
- Migrations are forward-only. Never edit one that has shipped; the next migration corrects it.
- Database changes deploy before the code that uses them, so expand first and contract in a later release (runbook D2).
- `supabase db reset` must pass from zero.
- **Every database object lives in a migration:** tables, policies, helpers, RPCs, triggers, views, and `pg_cron` jobs. Nothing that isn't SQL goes under `migrations/`.

**Naming and constraints** follow the reference's Conventions:

- `snake_case` names and `_id` foreign keys.
- Enums are `text` plus a `CHECK` constraint, never Postgres enums.
- `NOT NULL` on ids, foreign keys, statuses and `created_at`.
- `ON DELETE` follows the reference's rules: audit, safeguarding and ledger tables are never cascade targets.
- Index every foreign key and every sorted `(centre_id, …)` filter.
- Every tenant table carries `account_id`, plus `centre_id` where it's centre-scoped.
- `created_at timestamptz default now()` everywhere, and `updated_at` where the row is mutable.
- Foreign-key cycles are closed by an `ALTER` at the end of the slice.

**Settings** that a policy, invariant or view reads are typed columns on a per-domain settings row (#33). The `centre_settings` jsonb holds presentation only.

**Helpers**

- The 17 helpers are `SECURITY DEFINER` functions in the **`private` schema**, which the Data API doesn't expose.
- Each one sets `search_path = ''` and uses fully qualified names.
- Use them; never invent a predicate where a helper exists.

**Canonical patterns:**

```sql
-- centre-scoped read
create policy sel on <table> for select using (
  centre_id = any(private.auth_centre_ids())
  or private.in_support_session(account_id)
);

-- per-student read: a teacher reads the pupils they teach, not the centre roll
create policy sel_student_scoped on <table> for select using (
  private.has_role(centre_id, array['centre_admin'])
  or private.is_my_student(student_id)
  or private.owns_profile(student_id)
  or private.in_support_session(account_id)
);

-- every tenant write: the table's own role check, and the platform may be frozen
create policy ins on <table> for insert with check (
  <role check>
  and private.writes_allowed(account_id)
);
```

**Policy rules**

- Write **separate policies for select, insert, update and delete.** Never use a permissive `for all` policy on a tenant table.
- `is_superadmin()` grants **no tenant data**. It's true only for an AAL2 session (#71) and appears only on the platform tables the matrix lists. A superadmin reads tenant data only inside a time-boxed, tenant-visible support session (`in_support_session()`). Even then, the never-admit tables stay invisible.
- **Teacher scope:** teachers get `is_my_student()`; cover counts only for the covered dates. Centre-wide reads belong to `centre_admin`. Never widen a teacher policy to a bare membership check.
- **`writes_allowed(account_id)` checks every tenant write:** in the policy, and first thing in every tenant-writing RPC and endpoint, because `SECURITY DEFINER` and the secret key both skip policies.
  - It's false during maintenance, under read-only for that account, and for a suspended account (#35).
  - `raise_concern`, incident notes and message sends skip the read-only check.
  - Platform tables don't carry it.

**Restricted writes are RPC-only (#67).** Where a role may change only some columns, or a write must respect an invariant, the role gets no direct UPDATE or DELETE:

| What                                      | Only path                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| A teacher's class background              | `set_class_background()` (teachers have no UPDATE policy on `classes`) |
| `centres.code*`                           | `change_centre_code()`                                                 |
| `accounts.owner_profile_id`               | `transfer_ownership()`                                                 |
| `accounts.allegations_contact_profile_id` | `set_allegations_contact()`                                            |
| Every `memberships` write                 | `set_member_role()`, `set_dsl_role()`, or provisioning                 |

Column privileges back this up: `authenticated` has no UPDATE grant on the restricted columns.

**Audited reads (#66).** `student_health`, `safeguarding_incidents` and `safeguarding_incident_notes` have **no SELECT policy for any role.** They're read only through `read_student_health()`, `list_incidents()`, `open_incident()` and `student_chronology()`. Each applies the matrix rule and writes one `audit_log` row naming the reader, the time and the record ids, never the contents.

**Column-level rules are named views or RPCs** (`v_my_student_record`, `v_my_staff_record`, `v_my_submissions`, `v_my_answers`, `v_platform_status`, `my_staff()`). Never write a SELECT policy that pretends to filter columns.

**Views** take the `v_` prefix and `security_invoker = true`, so they run under the caller's policies. Define one view per metric and document each in its migration header. Never create a view that bypasses RLS.

**Revoke default grants.** RLS on a table whose `anon` or `authenticated` grant is wider than needed is still a hole. Grant the minimum per table and per column, and re-check after every migration.

**Triggers** handle below-the-API behaviour: flag scans, timesheet derivation, storage rollups and immutability guards. Keep them small, and test them.

**Seeds** live in `supabase/seed.sql`, mirroring the Bright Minds demo dataset, with stable, human-readable ids. They're synthetic only: never real names, emails or child data.

---

## 10. API (`apps/api`, Fastify on Railway)

**Plugins**

| Plugin                | Rule                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment           | Zod-validated, fails fast (§15)                                                                                                                                                                                                                                                                                                                                         |
| CORS                  | Exact allow-list from `WEB_ORIGIN`. `MARKETING_ORIGIN` is added on `GET /v1/plans` only. Never `*` with credentials; never reflect the `Origin` header                                                                                                                                                                                                                  |
| Auth                  | JWT verified against the JWKS → `request.user` (§11)                                                                                                                                                                                                                                                                                                                    |
| `@fastify/helmet`     | Security headers                                                                                                                                                                                                                                                                                                                                                        |
| `@fastify/rate-limit` | **Postgres-backed store** over `rate_limit_counters` (#14); sign-in also counts in `auth_attempts`. Never Redis, and never the in-memory default once there's more than one instance, because it silently multiplies every limit. Tighter limits on auth, signup, password reset, PIN login, claim, guardian approval, invitation acceptance, email sending and exports |
| Request-id logging    | —                                                                                                                                                                                                                                                                                                                                                                       |
| Sentry                | §17                                                                                                                                                                                                                                                                                                                                                                     |

Set `trustProxy` correctly for Railway. Without it, IP-based rate limiting and `audit_log.ip` can be spoofed through `X-Forwarded-For`.

**When an endpoint may exist.** Only for:

- secrets (R2 signing, Stripe, Resend);
- auth flows that mint sessions;
- webhooks;
- heavy jobs;
- the two documented exceptions: `PUT /v1/classes/:id/background` (registry validation the database can't do) and the public, cached `GET /v1/plans`.

Plain CRUD goes through PostgREST under RLS; don't add endpoints for it. Every endpoint must appear in reference Part III.

**Every handler:**

- Validates body, params and query with a zod schema using `.strict()`. Unknown fields are rejected, not ignored.
- States its authorization check explicitly, even where RLS also covers it.
- Runs `assertCentreAccess` before any secret-key operation. The secret-key client (`supabaseAdmin`) bypasses RLS: gate every use.
- Calls `writes_allowed()` first on tenant writes.
- Returns the error envelope. Clients get generic messages; logs get the detail. No stack traces, Postgres errors or file paths in a response.
- Returns `404` rather than `403` for tenant resources the caller shouldn't know exist.

**Auth attempts.** Every attempt writes `auth_attempts` and checks `account_lockouts` **before** calling Supabase Auth. Turnstile tokens are single-use: on staff login, pass the token through to Supabase Auth rather than verifying it twice.

**Webhooks** (Stripe, Resend) verify the signature against the **raw body**, check the timestamp against replay, and are idempotent through `processed_events`. Never parse the body before verifying it.

**Correctness rules:**

- Idempotency keys on every endpoint that creates a payment, an invoice or a charge.
- Multi-step flows (claim, guardian approval, enrolment, signup, invitation acceptance) validate state server-side at every step.
- Transactions and row locks on anything with a limit, a balance or a capacity.
- Reject negative and zero quantities and amounts, and state the rounding direction on every money calculation.
- A server-enforced pagination cap.
- Body size limits and timeouts on every route, and a timeout on every outbound call.
- No debug mode, route introspection or `X-Powered-By` in production.

**Validation and injection:**

- All SQL is parameterised. Validate ids as UUIDs before they reach the database.
- **Never build an R2 object key or a file path from user input.**
- **SSRF:** any fetch of a user-supplied URL allowlists the scheme and blocks private ranges (`127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254.169.254`), after redirects and after DNS resolution.
- **Open redirects:** validate `?redirect=` and `?next=` against an allowlist of relative paths. Claim links and guardian magic links are the live cases.
- **CSV injection:** every CSV export prefixes cells beginning with `=`, `+`, `-` or `@`.
- **Header injection:** strip CR and LF from anything that reaches an email field or a header.
- **Mass assignment:** never spread a request body into an insert or update. Allowlist the columns through a zod schema:

```ts
// wrong: a client-supplied column walks straight in
await supabase.from('profiles').update(req.body).eq('id', id);

// right
const patch = updateProfileSchema.parse(req.body); // .strict()
await supabase.from('profiles').update({ display_name: patch.display_name }).eq('id', id);
```

- **Never `select *`.** List columns explicitly, and never ship a field the client shouldn't hold.

---

## 11. Sessions and auth (#64)

**Topology — decided, don't re-derive.**

- The web app is `app.klasio.com` and the API is `api.klasio.com`. They're cross-origin but **same-site**.
- The login endpoints (`/v1/auth/staff/login` + `/mfa/verify`, `/v1/auth/student/login`, `/v1/invites/:token/accept`) do two things:
  - return a short-lived **access token** in the response body;
  - set the **refresh token** as an HttpOnly, Secure, `SameSite=Lax`, `__Host-` cookie on `api.klasio.com`, with no `Domain` attribute.
- The web app holds the access token **in memory only** and passes it to supabase-js. PostgREST and Realtime then authenticate exactly as RLS expects.
- A page reload calls `POST /v1/auth/refresh`. `POST /v1/auth/logout` revokes the refresh-token family; `{ "everywhere": true }` revokes every session.
- A Vercel preview on `*.vercel.app` is cross-site and can't carry the cookie. Previews authenticate through a `*.klasio.com` origin, or run signed out. Never "fix" a preview by persisting a token or by setting `SameSite=None`.

**Staff sign-in** goes only through the API endpoints, which own lockouts. Never call `supabase.auth.signInWithPassword` from the browser.

**CSRF.** Every state-changing request checks `Origin` (falling back to `Referer`) against the exact allow-list, and destructive actions also carry a CSRF token. **No state change on `GET`, ever.**

**JWT verification.** Verify against the project JWKS with the algorithm **pinned**, checking `iss`, `aud` and `exp`. Never decode a token without verifying it.

**Rotation:**

- Rotate the session on login.
- Invalidate **every** session on a password change, an MFA change, or a role revocation.
- Refresh tokens rotate, with reuse detection that kills the whole family.
- Enforce both an idle timeout and an absolute timeout. Sessions holding safeguarding access get the shorter pair.

**MFA:**

- TOTP is mandatory for **every staff member** (#20).
- `is_superadmin()` requires AAL2 (#71).
- Step-up re-authentication is required for: changing email, password or MFA; transferring ownership; changing roles or the allegations contact; editing billing details; and opening a safeguarding record.

**Passwords.** At least 12 characters, checked against HaveIBeenPwned through the k-anonymity range API, with no composition rules. Reset tokens are high-entropy, single-use and stored hashed. They're valid for 15–60 minutes and invalidated on use and on any password change.

**PIN login is the weakest surface.** Under-13s are PIN-only.

- PINs get much tighter limits, per pupil and per centre.
- A hard lockout can only be cleared by staff.
- Turnstile applies.
- The login is bound to a centre context and never reveals whether a username exists.

**Identical responses and timing** for "no such user" and "wrong credential": on staff login, student login, signup and password reset alike.

**Turnstile** covers staff login, student login, signup, password reset, the claim page, guardian approval and invitation acceptance.

---

## 12. Testing

| Tool                | Owns                                                                                                         | Location / command                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| **pgTAP**           | The RLS isolation suite: two accounts and the named actors (see its README)                                  | `supabase/tests/`, run with `supabase test db`                                   |
| **Vitest**          | Unit, RPC-behaviour and endpoint tests, against the local Docker stack with per-role clients                 | `npm run test`                                                                   |
| **Playwright**      | Cross-role smoke tests                                                                                       | `e2e/`                                                                           |
| **Testing Library** | Behaviour tests for interactive components                                                                   | no snapshot-only tests                                                           |
| **Storybook**       | Every component state as a story. Each story also runs as a test, with an axe check (a11y and Vitest addons) | `Name.stories.tsx` beside the component; `npm run storybook` in `apps/web` (#72) |

**Every slice adds:**

- **Two-centre isolation** for every new table: Account A can't select, insert, update or delete Account B's rows.
- **Per-role allow and deny,** including the multi-role case: one profile holding admin and teacher at one centre passes both checks.
- **Teacher scope:** another teacher's pupil, guardian, health, result and submission rows are invisible. Cover grants access for the covered dates only.
- **Support sessions:** a superadmin with no session reads nothing. Inside a session, the never-admit tables stay invisible.
- **Audit assertions:** every audited RPC asserts its `audit_log` row, and every audited read asserts one, without the contents.
- **Restricted writes:** a direct UPDATE or DELETE is refused wherever an RPC is the only path.
- **Every RPC:** the happy path, permission denied, and cross-tenant denied.
- **Every endpoint:** auth missing or invalid, the validation-failure shape, the happy path, and a tenant mismatch.
- **Limits and balances:** negative and zero quantities, rounding, and race conditions on anything with a limit or a balance.

**Definition of done** (the plan's):

- `npm run lint && npm run typecheck && npm run test` all green.
- `supabase db reset` runs clean from zero.
- `supabase test db` green, with Account A vs B cases for every new table.
- Audited RPCs have their audit assertions.
- No mocks in `apps/web`. `*.stories.tsx` are the one carve-out: they may hold literal example props and are never imported by app code (#74).
- Mapped screens work against real data on a preview deploy.
- Seeds updated.
- `docs/PHASE-<N>-INVENTORY.md` written.

---

## 13. Repo layout and file placement

One npm-workspaces monorepo (Node 22), plus the separate `klasio-marketing` repo.

```
klasio/
├─ apps/
│  ├─ web/                      Vite + React + TS → Vercel (klasio-web)
│  │  ├─ .storybook/            Storybook config: stories from src/ and packages/ui (#72)
│  │  └─ src/
│  │     ├─ app/routes/         Pages — thin; assemble feature pieces, no logic, no fetching
│  │     ├─ features/<domain>/  Feature modules (below)
│  │     ├─ components/         Shared composites used by ≥ 2 features (PageHeader, EmptyState, class-cover…)
│  │     ├─ hooks/              Cross-feature hooks only
│  │     └─ lib/                Singletons: supabase.ts (publishable key), queryClient.ts, env.ts
│  └─ api/                      Fastify + TS → Railway (klasio-api)
│     └─ src/
│        ├─ routes/             Handlers, grouped by domain
│        ├─ services/           Privileged logic (R2, PDFs, Stripe sync, outbox worker)
│        ├─ plugins/            env, CORS, auth, helmet, rate limit, Sentry
│        └─ lib/                Service clients: supabaseAdmin (secret key), r2, stripe, resend
├─ packages/
│  ├─ ui/src/                   Presentation-only primitives (Button, Input, Modal…), styles/tokens.css, styles/global.css, index.ts
│  ├─ shared/src/               schemas/ (zod), format/ (dates, money), constants/, types/, env/, class-covers/
│  └─ db/src/                   types.gen.ts (generated by `npm run db:types` — never hand-edit), index.ts
├─ supabase/                    config.toml, migrations/, tests/ (pgTAP), seed.sql
├─ e2e/                         Playwright cross-role smoke tests
└─ docs/                        PHASE-<N>-INVENTORY.md (the reference, plan, runbook and prompts live in the prototype repo's docs/)
```

### Three load-bearing rules

**1. Colocate by feature, not by type.** Every slice of product functionality lives in `apps/web/src/features/<domain>/`:

```
features/attendance/
├─ components/   UI used only by this feature (+ *.module.css beside each)
├─ api.ts        All data access: typed Supabase reads and .rpc() calls
├─ hooks.ts      TanStack Query hooks wrapping api.ts
├─ types.ts      Feature-local types
└─ *.test.tsx    Colocated tests
```

Pages in `app/routes/` stay thin. No Supabase call happens outside `features/*/api.ts`.

**2. All database objects live only in `supabase/migrations/`.** The apps never define schema. They consume the database through the typed client and `packages/db` types.

**3. Validation schemas live once, in `packages/shared/src/schemas/`.** The browser form and the API payload validate against the same definition.

### Where does it go?

| Adding…                                                                | Goes in                                      | Notes                                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| A page or screen                                                       | `apps/web/src/app/routes/`                   | Thin; register its id in `NAV_CONFIG` first                                      |
| A design-system primitive                                              | `packages/ui/src/`                           | Presentation only, with `Name.module.css` beside it                              |
| A shared composite                                                     | `apps/web/src/components/`                   | Used by two or more features                                                     |
| A feature's own screen piece                                           | `…/features/<domain>/components/`            |                                                                                  |
| Data reads and writes from the app                                     | `…/features/<domain>/api.ts`                 | Typed Supabase client or `.rpc()` only                                           |
| TanStack Query hooks                                                   | `…/features/<domain>/hooks.ts`               | No raw Supabase calls in components or hooks                                     |
| Validation                                                             | `packages/shared/src/schemas/`               | One zod schema for web and API                                                   |
| Date or money formatting                                               | `packages/shared/src/format/`                |                                                                                  |
| A shared constant, enum or type                                        | `packages/shared/src/constants/` or `types/` |                                                                                  |
| A privileged operation                                                 | `apps/api/src/services/`, wired in `routes/` | Always `assertCentreAccess`                                                      |
| A Fastify plugin                                                       | `apps/api/src/plugins/`                      |                                                                                  |
| A service client                                                       | `apps/api/src/lib/`                          | The secret key never leaves `apps/api`                                           |
| A table, column, index, policy, helper, RPC, trigger, view or cron job | `supabase/migrations/`                       | RLS goes in the same file as its table                                           |
| Regenerated DB types                                                   | `packages/db/src/types.gen.ts`               | `npm run db:types`; never hand-edit                                              |
| A unit or component test                                               | Colocated `*.test.ts(x)`                     | Vitest + Testing Library                                                         |
| A component story                                                      | Colocated `Name.stories.tsx`                 | Sidebar `UI/…`, `Components/…` or `Features/<domain>/…`. No "kitchen sink" route |
| A tenant-isolation / RLS test                                          | `supabase/tests/`                            | pgTAP; every new table needs one before merge                                    |
| An end-to-end smoke test                                               | `e2e/`                                       | Playwright                                                                       |
| Demo data                                                              | `supabase/seed.sql`                          | Synthetic only                                                                   |

### What never gets a new file without written justification

- A page id that isn't in `NAV_CONFIG`.
- An eighth global in `AppProvider`.
- A fourth package in `packages/` (beyond `ui`, `shared` and `db`).
- A barrel `index.ts` inside a feature folder.
- Anything under `supabase/migrations/` that isn't SQL.

---

## 14. Files and uploads (Cloudflare R2)

- **Validation runs in the API, before the R2 write.** `POST /v1/files/:id/confirm` verifies the stored object rather than trusting the uploader.
- **Validate by magic bytes,** not by extension or the client's `Content-Type`. Each surface has an allowlist of accepted types.
- **Object keys are generated server-side.** The user's filename is metadata only.
- **Size and content checks:**
  - Size limits are enforced at the proxy and in the application.
  - The pooled quota is checked before signing.
  - Every upload is scanned for malware by the private ClamAV `scanner` service (#82). A file moves `pending` → `scanning` → `confirmed`, or `quarantined` if flagged, and only a `confirmed` file is ever signed for download.
  - Decompression bombs are rejected.
- **Buckets are private.** Access is always a short-lived presigned URL from `POST /v1/files/:id/sign-download`, gated by the same permission check as the row, including `resource_can_open()` for resource files.
- **Images and downloads:**
  - SVGs carry scripts: sanitise or reject them.
  - **Strip EXIF (including GPS) from images.** These are photographs of children.
  - Serve downloads with `Content-Disposition: attachment`.
- **Deletion.** `DELETE /v1/files/:id` refuses the `archive` and `locked` retention categories. Safeguarding files are tombstoned and never removed from R2 by a user action.

---

## 15. Secrets and environments

- Secrets never go in code, git, the client bundle, logs, error messages or URLs. `.env*` is git-ignored except `.env.example`, which holds dummy values only.
- **Use runbook D4's variable names exactly.** The browser reads only `VITE_` values.
- **Validate every environment variable at startup with a zod schema,** with no defaults outside `development`. A misconfigured deploy must fail fast rather than run half-authorised.
- **Separate secrets per environment.** A development key never opens staging or production, which is why R2 issues one token per bucket.
- If a secret ever touches git history, **rotate it**. Removing the commit isn't enough.
- **Local development runs Supabase in Docker** (`supabase start`). There's no cloud development database, and no production credential ever reaches a laptop or an agent.
- Secret scanning runs in pre-commit and in CI (gitleaks), plus GitHub push protection where the plan includes it.

---

## 16. Safeguarding and children's data

- **Raising a concern** is available to every staff member from every screen. Never gate it behind a role, a plan or the Safeguarding page.
- **A raiser reads their own concern's status and nothing else:** not its notes, and not anyone else's concern.
- **Restricted concerns:**
  - A concern about someone holding a `dsl_role` is readable only by the account owner.
  - A concern about the account owner is readable only by the account's **allegations contact** (#68).
  - Neither is visible to any DSL, including the subject, or **inferable by counting**.
- **Append-only records.** Incident notes are append-only, enforced at the database level: UPDATE and DELETE are denied for every role.
- **Messages are immutable,** and so are class-post and comment bodies (#65).
- **Quiet hours never block a send.** They gate notification delivery and raise an `out_of_hours` flag reason. A blocked message from a pupil is a safeguarding failure, not a safeguarding control.
- **Pupil threads.** A thread with any student participant is **text-only** (`messages.file_id` must be null), and `monitored` can't be cleared. Pupils never start a conversation.
- **AADC defaults are code, not configuration:**
  - Under-13s are PIN-only, and a null date of birth counts as under-13.
  - Non-critical notifications default off.
  - A pupil's notification preferences are in-app only.
  - Rank shows only under `show_rank_to_students` and `rank_min_age`.
  - Class averages show only under `show_class_average_to_students` (default off).
  - No accessibility or study-reminder toggle ships before the feature behind it (#61).
- **Pupils see staff only through `my_staff()`** (#69).
- **No student-role analytics events.** Zero, not "minimal".
- **Logging.** Never log passwords, tokens, PINs, session ids, claim codes, or pupil personal data. Scrub request bodies in Sentry.

---

## 17. Observability, analytics and data protection

- **Sentry** runs in `apps/web` and `apps/api` from Phase 1.
  - It's initialised env-gated: a clean no-op with no DSN.
  - Errors are captured through the central error handler, and session replay is off.
  - Context may include ids (user, centre, request), but never names, emails, health data or message bodies.
  - Release tagging, source-map upload and alert rules are formalised in Phase 16.
- **PostHog** starts in Phase 8.
  - It's **EU cloud only**, and **staff-only**: it initialises only when `activeRole` is `centre_admin` or `teacher` (an owner always holds `centre_admin`).
  - It doesn't load until cookie consent is given, and consent defaults to off.
  - No session recording, and no autocapture anywhere in the authenticated app.
  - Event names follow `domain:action`.
- **No second datastore** (#14). Postgres is the only store:
  - queues are the outbox plus `FOR UPDATE SKIP LOCKED`;
  - rate limits and lockouts are Postgres-backed;
  - caching is TanStack Query plus Postgres.
- **Residency is fixed:** Supabase in `eu-west-2`, R2 on the EU **jurisdiction** (not a location hint, and unchangeable after bucket creation), Railway EU West, Sentry EU. No provider is added without checking where it stores and processes data.
- **Retention is enforced in code** by the `pg_cron` sweeps, per data category. Safeguarding is the stated exception: tombstoned and retained.
- **Subject access exports contain the subject's own data only.** No staff `notes`, nobody else's data, and nothing that identifies a third party, such as a sibling's invoice lines.
- **`audit_log` is append-only,** with its own retention period. Centre admins read their own centre's rows. Platform rows (`centre_id IS NULL`) are superadmin-only.
- **Alerts** fire on spikes in 401s, 403s and 5xxs, failed staff logins, failed PIN attempts, lockouts, and unusual export or download volume. `v_suspicious_activity` feeds the security console. An **external** uptime monitor watches `/v1/health` (runbook C6).

---

## 18. Dependencies and CI

- The lockfile is committed, and CI installs with `npm ci`. Dependabot or Renovate is on, and `npm audit` runs in CI.
- GitHub Actions are pinned to commit SHAs, and `GITHUB_TOKEN` gets minimal permissions.
- **CI on every PR** (runbook D4):
  - lint, typecheck and build;
  - `supabase start`, `supabase db reset` and `supabase test db`;
  - Vitest;
  - the Playwright smoke tests;
  - Semgrep;
  - secret scanning.

  Not CodeQL: code scanning on a private repo needs GitHub Advanced Security.

- **Releases:** `release.yml` is the only way to production (runbook D2).
- **Branch protection** requires status checks, and nobody pushes directly to `main`. Add required reviews only once there's a second developer.
- Keep Node, Fastify and the Supabase client patched.

---

## 19. Never

- Add Tailwind, CSS-in-JS or utility-class frameworks.
- Add AI features, AI dependencies or AI-flavoured copy.
- Create a parent or guardian login, role or dashboard.
- Store a derivable value, or compute a metric in the UI.
- Ship a table without RLS and isolation tests, or an audited action without its audit assertion.
- Use the secret key anywhere a user can reach without an explicit tenant check.
- Put a token in `localStorage` or `sessionStorage`, or change state on a `GET`.
- Read a health or safeguarding record except through its audited RPC.
- Edit or delete a message, a safeguarding note, an audit row or a retention-locked file, including in seeds or tests that simulate it succeeding.
- Hardcode a colour, date format or currency format outside the token and format layers.
- Add Redis, a message broker or any second datastore.
- Track student-role users in analytics, or enable session recording or autocapture.
- Use `select *`, or spread a request body into an insert or update.
- Run any git command that writes.
