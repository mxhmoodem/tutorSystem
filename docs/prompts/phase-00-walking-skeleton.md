# Phase 0 — Walking skeleton

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 0), the setup runbook and the UI component inventory. Those documents live in the prototype repo, checked out beside this one at `../tutorSystem/docs/`.

**Type:** horizontal infrastructure. The goal: every later phase lands on a repo that builds, tests, checks its own security and deploys.

---

## 1. Read first

1. **`CLAUDE.md`** (this repo): the rules for how you build. Pay particular attention to:
   - §3 workflow (**no git writes, ever**)
   - §7 styling and §8 web app
   - §12 testing, §13 layout, §18 CI
2. **`../tutorSystem/docs/all-aces-development-plan.md`:**
   - **Phase 0**;
   - locked decisions #1, #2, #3, #5, #6, #8, #9, #19, #72, #73, #75, #78 and #79;
   - the Definition of done.
3. **`../tutorSystem/docs/all-aces-setup-runbook.md`:** the decisions table, B3 (Vercel), B4 (Railway), D1 (repo layout), D2 (branches and the release flow), D4 (environment variables and CI) and D5 (local development).
4. **`../tutorSystem/docs/UI-COMPONENT-INVENTORY.md`:** §1 (foundations), §6 (the per-component checklist) and §7 (Storybook and testing).
5. **Prototype design sources** (`../tutorSystem/`):
   - `shared.jsx`: `DS` at :35, `STATUS_TONES` at :207, `LAYOUT` at :16, the role colours in `NAV_CONFIG` at :515, and the icon set `PATHS` / `Icon` at :77–151;
   - `404.html`, the not-found page's design.

Those documents are the spec. Where this prompt disagrees with them, they win: stop and say so in your report.

---

## 2. Starting state

Run CLAUDE.md §3 Step 0 and confirm each item below. Some of it may still be uncommitted, so check `git status` and treat the working tree as the starting point.

**Already in place:**
- The Phase 0a scaffold (commit `24c881e`) plus the audit's fixes. Workspaces `apps/web`, `apps/api`, `packages/shared` and `packages/db`, named `@klasio/*`, with dependencies pinned exactly.
- `GET /v1/health` → `{ "status": "ok" }` and `GET /v1/version` → `{ sha, startedAt }`. A `start` script runs the API with tsx.
- Env schemas use the runbook D4 names, and refuse to boot outside development when a required variable is missing.
- CI runs typecheck, lint and build only.

**Missing:**
- `packages/ui`, `e2e/`, the `features/` folders and the not-found route;
- a test runner, any test, and Supabase in CI;
- `release.yml`.

**Known problem:** `npm audit` reports 25 advisories (4 critical, 12 high).

---

## 3. Scope

### 3.1 Dependency health

- Clear every critical and high advisory, so `npm audit --audit-level=high` exits 0.
- Prefer the smallest change that clears each one. Where only a major upgrade does, take it and adapt the code. On 11 Dec the candidates were fastify 5, a newer vite and zod 4.
- Re-pin exactly, and record each version change, with the advisory it clears, in the phase inventory.

### 3.2 `packages/ui` foundations (`@klasio/ui`)

Build the foundations from the inventory's §1.

**Workspace setup:**
- A new workspace shaped like `packages/shared`: `package.json`, `tsconfig.json`, and a `src/index.ts` barrel.
- Add it to the TypeScript paths and Vite aliases.

**`src/styles/tokens.css`:** every custom property CLAUDE.md §7 lists.
- Port the values from the prototype's `DS`, `STATUS_TONES`, `LAYOUT` and role colours, with one change: **the accent becomes teal `#0F9D7F`**, with a 50–900 ramp.
- Status tones are bg/fg pairs.
- Include spacing (`--s-1` 4px … `--s-8` 48px), radii (6 / 10 / 14px), shadows and font stacks.
- Separate the groups with group comments (§6).

**`src/styles/global.css`:** the reset, base typography, the focus-visible ring, the selection colour, and a `prefers-reduced-motion` rule (#79). Move the contents of `apps/web/src/styles/global.css` here. `apps/web` imports both stylesheets once, in `main.tsx`.

**Fonts:** `@fontsource-variable` for Plus Jakarta Sans, Inter and JetBrains Mono. These are new dependencies, justified by §7.

**`setAccent(hex)`:** rewrites `--accent-*` at runtime (inventory §1). Never caches a resolved colour.

**`Icon`** (#78):
- wraps `lucide-react` with a typed `name` union, starting with only the names the not-found page needs;
- 18px at a 1.75 stroke;
- `aria-hidden` unless it's given a `label`.

**Every component meets the inventory's §6 checklist:**
- typed props extending the native element, with `className` passed through and the ref forwarded;
- a CSS Module on tokens;
- stories;
- a behaviour test;
- axe-clean;
- exported from the barrel.

### 3.3 Storybook (#72)

In `apps/web`, set up as the inventory's §7 describes:
- the a11y and Vitest addons;
- stories from `apps/web/src` and `packages/ui/src`;
- `preview.ts` imports the tokens and global CSS once, adds a toolbar control that calls `setAccent`, and adds 1024px and 768px viewports;
- sidebar names `UI/…`, `Components/…` and `Features/<domain>/…`.

**Scripts:** `npm run storybook`, plus a script that runs every story as a test.

**Stories:**
- `UI/Icon`;
- `Foundations/Tokens`, rendering the colour ramps, status tones, type scale and spacing straight from the CSS variables, so a token change shows up immediately.

### 3.4 `apps/web`

- **Folders:** `src/features/`, `src/components/` and `src/hooks/`, each with a `.gitkeep`.
- **A catch-all not-found route** in TanStack Router (`notFoundComponent`), designed from the prototype's `404.html`. Build it with tokens and `Icon` only: no inline styles, no hex values.
- **`apps/web/vercel.json`** (the Vercel project's root directory, runbook B3). Every path rewrites to `index.html`. It sets these headers (CLAUDE.md §8):

  | Header | Value |
  |---|---|
  | `Content-Security-Policy` | `default-src 'self'`; `script-src 'self'`; `style-src 'self'`; `img-src 'self' data:`; `font-src 'self'`; `connect-src 'self' https://api.klasio.com https://api-staging.klasio.com`; `frame-ancestors 'none'`; `base-uri 'self'`; `form-action 'self'`. No `unsafe-inline` and no `unsafe-eval`: the production build has no inline scripts, so no nonce is needed. If one becomes necessary, raise it. Phase 1 adds the Supabase origins |
  | `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
  | `X-Content-Type-Options` | `nosniff` |
  | `Referrer-Policy` | `strict-origin-when-cross-origin` |
  | `Permissions-Policy` | Deny camera, microphone, geolocation and payment |

### 3.5 `apps/api`

- Add a `src/services/` folder.
- Add **no other routes or plugins.** CORS, helmet, rate limiting, the auth plugin, the error envelope and Sentry arrive with Phase 1's first real endpoints.

### 3.6 Test runners and scripts

- **Vitest**, Testing Library and one DOM environment (jsdom or happy-dom: pick one and justify it), all as pinned dev dependencies. Add a root `test` script that runs `npm run test --workspaces --if-present`.
- **Tests to write:**
  - `apps/api`: `buildApp().inject` covers `GET /v1/health` (200, `{ status: "ok" }`), the shape of `GET /v1/version`, and `GET /health` (404).
  - `packages/shared` env schemas:
    - staging with nothing set fails, naming every required variable;
    - production also requires `MARKETING_ORIGIN`;
    - development fills the local defaults.
  - `apps/web`: an unknown path renders the not-found page.
- **pgTAP:** `supabase/tests/000_smoke.test.sql` (`begin; select plan(1); …; select * from finish(); rollback;`), so `supabase test db` has something to run. Enable pgTAP as the Supabase CLI docs describe for `supabase test db`.
- **Typegen:** replace the hand-written `packages/db/src/types.gen.ts` with real output from `npm run db:types` against the local stack.
- **Playwright** in `e2e/` (`@playwright/test`, pinned, Chromium only). One smoke spec checks three things: the web root renders, an unknown path renders the not-found page, and the API's `GET /v1/health` answers. The config starts `vite preview` and the API itself.

### 3.7 CI and release (runbook D2, D4; CLAUDE.md §18)

**`.github/workflows/ci.yml`** runs on pull requests and on pushes to `main`. Jobs:

| Job | Steps |
|---|---|
| **verify** | `npm ci`, lint, typecheck, build, `npm run test`, the Storybook story tests, `npx prettier --check .` |
| **database** | `supabase/setup-cli`, `supabase start`, `supabase db reset`, `supabase test db`; then `npm run db:types`, failing if `packages/db/src/types.gen.ts` changed (the drift check) |
| **e2e** | Playwright against the built web app and the API |
| **security** | `npm audit --audit-level=high`; Semgrep CLI with the TypeScript, React and Node registry rulesets (`semgrep scan --error`, no account); gitleaks. If the gitleaks Action needs a licence for organisation repos, run its CLI or Docker image instead |
| **ci** | `needs` every job above. Branch protection requires a check named `ci` (runbook D2) |
| **migrate-staging** | On pushes to `main` only, environment `staging`: `supabase link` and `supabase db push`, with the D4 secrets |

- Pin every action to a full commit SHA, with the version in a trailing comment.
- Set `permissions: contents: read` at the top, widened per job only where needed.

**`.github/workflows/release.yml`** (runbook D2):
- triggered by `workflow_dispatch` with the `main` commit to release, in environment `production`;
- confirms that commit passed `ci` and is what staging runs;
- runs `supabase db push` against `klasio-prod`;
- fast-forwards `production` to that commit with the release credential. Never force-push.

### 3.8 Founder actions: list them in your report, done or not

These aren't yours to do, but the phase exit depends on them. All are from the runbook:
- **Runbook stages:** A–C complete.
- **Vercel:** the `klasio-web` project connected, with root directory `apps/web` and "Include files outside the Root Directory" on.
- **Railway:** service on the repo root; build command `npm run build --workspace apps/api`, start command `npm run start --workspace apps/api`, health path `/v1/health`, region EU West.
- **GitHub environments:** `staging` and `production`, with their secrets.
- **Branch protection:** on `main` (required check `ci`) and on `production` (only the release workflow may move it).

---

## 4. Out of scope

- Any table, migration, policy, RPC or seed (Phase 1).
- API plugins (CORS, helmet, rate limiting, auth, the error envelope) and Sentry (Phase 1).
- Any primitive beyond `Icon`. The ★ core set arrives with Phase 1's screens (#75).
- Chart libraries: an open ruling in the plan.
- The marketing site (Phase 17).

---

## 5. Work order

1. Step 0 inventory (CLAUDE.md §3).
2. Dependency health (§3.1).
3. `packages/ui` foundations and Storybook (§3.2–3.3).
4. `apps/web` and `apps/api` (§3.4–3.5).
5. Test runners and scripts (§3.6).
6. CI and release (§3.7).
7. Verify everything locally, then report.

---

## 6. Definition of done

**The plan's exit:** `GET /v1/health` returns 200 on staging; CI is green on a pull request, including `supabase db reset` against the Docker stack; and each pull request gets a working preview deploy. Staging and previews need the founder actions in §3.8.

**Proven locally, before the report:**
- `npm run lint && npm run typecheck && npm run test` green; `npm run build` green; the story tests green; `npx prettier --check .` clean.
- `supabase start && supabase db reset && supabase test db` green, and `npm run db:types` leaves no diff.
- `npx playwright test` green.
- `npm audit --audit-level=high` exits 0.
- `docs/PHASE-0-INVENTORY.md` written from the template, recording every dependency added or upgraded.

---

## 7. Report

Follow CLAUDE.md §3.9:
- the paths you changed;
- every command above, with its output;
- deviations and why;
- a Decisions block (the DOM environment choice, any major upgrade);
- the §3.8 founder checklist;
- a suggested commit message, e.g. `chore: phase 0 walking skeleton`. As text, never as an action.
