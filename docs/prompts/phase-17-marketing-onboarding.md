# Phase 17 — Marketing site + onboarding polish ⟶ Milestone M5

> **Build prompt for Claude Code.** Generated 11 December 2026 from the development plan (Phase 17) and the setup runbook, both in `../tutorSystem/docs/`. **This phase works in two repos.** Part 17A runs from the root of `klasio-marketing`; Part 17B runs from the root of `klasio`.

**Type:** vertical slice, **Milestone M5 (marketing live).**
- The marketing site owns the top of the funnel, and its **only** link into the app is signup.
- In-app onboarding lets a new account get going without support.

Stop and report at the end of 17A.

---

## 1. Read first

1. **The plan:** **Phase 17** and its M5 exit criteria; decisions #19 (a separate Next.js repo, the existing July repo renamed and reused), #36 (the status page stays private), #37 (signup and the marketing site read `GET /v1/plans`; the only link in is `/signup?plan=<code>`).
2. **The runbook:**
   - A1 (`klasio.com` and `www.klasio.com`);
   - A3 and B3 (the `klasio-marketing` repo and Vercel project, created by the founder);
   - D4 (`MARKETING_ORIGIN` is the one extra CORS origin, on `GET /v1/plans` only).
3. **The plan's divergence row *Brand colour*:** the marketing repo uses `#5B21FB`. The brand is teal `#0F9D7F`.
4. **For Part 17B:** `CLAUDE.md` in the monorepo; the Phase 1 signup and setup checklist; the prototype's `Onboarding.jsx`.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0:
- Phases 0–16 are complete;
- `GET /v1/plans` serves the synced catalogue, with `MARKETING_ORIGIN` allowed in production;
- **the founder has moved the July repo into the organisation and renamed it `klasio-marketing`,** and created its Vercel project (runbook B3).

If any of these isn't true, stop and report.

---

## 3. Part 17A — Marketing site (`klasio-marketing`)

1. **Rename** every remaining old product name to "All Aces" in visible copy, metadata and the `package.json` description (infra identifiers follow the runbook's rename checklist), and apply the teal brand.
2. **Pages and SEO:** the pages the plan names, for `klasio.com`, with SEO metadata and structured data.
   - The copy is about tuition centres and private tutors.
   - **No AI claims or AI-flavoured copy.**
   - No parent-portal promises: guardians have no login.
3. **Pricing:**
   - read from `GET /v1/plans` (with caching), rather than hardcoding prices;
   - use the canonical codes: `starter`, `growth`, `scale`, `solo_free`, `solo_core`, `solo_pro`;
   - each plan's call to action links to `https://app.klasio.com/signup?plan=<code>`. **That's the only link into the app.**
4. **Analytics:** consent-gated, configured separately from the app, off until consent is given.
5. **Security headers:** set at the Vercel level.
6. **Checks:** follow the repo's own conventions; add a build, typecheck and lint check if they're missing. Pin dependencies exactly.

**Checkpoint 17A:** the site builds, and the preview deploy renders the live plan list from staging. Report, then stop.

---

## 4. Part 17B — In-app onboarding polish (`klasio`)

1. **Guided first-run flows** on top of the Phase 1 signup and setup checklist:
   - for account owners: create a centre → invite staff → create the first class;
   - for solo tutors: add students → the first lesson → the first invoice.
2. **In-app help:** contextual tips, and empty-state guidance on every empty surface. This text is not marketing copy.
3. **The owner welcome sequence:** transactional email through the outbox (React Email), **not** marketing email.
4. **The console's activation funnel** starts at "Started signup".
5. **Tests:**
   - Playwright: a brand-new account completes onboarding without help, from the marketing site's signup link to a first class or a first invoice;
   - Vitest for the email sequence's scheduling.

---

## 5. Out of scope

- A public status page (#36).
- Any marketing-site link into the app other than signup.
- Marketing (non-transactional) email.

---

## 6. Definition of done

**The plan's M5 exit:**
- The marketing site is live.
- A new account can complete onboarding without support.
- NPS ≥ 7 from the pilot centre. The founder runs that survey; report readiness.

**Plus, for Part 17B, the plan's Definition of done**, and `docs/PHASE-17-INVENTORY.md` (monorepo) written.

---

## 7. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers the plan-list caching, the consent mechanism, and the welcome-sequence timing.
