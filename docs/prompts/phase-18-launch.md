# Phase 18 — Launch ⟶ Milestone M6

> **Build prompt for Claude Code.** Generated 11 December 2026 from the development plan (Phase 18) and the setup runbook, both in `../tutorSystem/docs/`. Parts 18A and 18C run from the root of `klasio`. **Part 18B runs in the prototype repo** (`tutorSystem` / `klasio-prototype`).

**Type:** horizontal launch preparation, **Milestone M6.** No new product features. Much of this phase is founder work (domains, Stripe live mode, paging). The agent's job is to make the repos ready, write the runbooks, and verify.

---

## 1. Read first

1. **The plan:** **Phase 18** and its M6 exit criteria; decisions #30 (support by email, with published response targets), #36 (the status page stays private).
2. **The runbook:**
   - A1 (hostnames);
   - C1 (Stripe live mode, the webhook endpoints);
   - **C6 (the external uptime monitor):** watch `/v1/health` and `app.klasio.com`, page by email and phone, and run outside Railway, Supabase and Vercel;
   - D2 (the release flow).
3. **`CLAUDE.md`** §17 (alerts) and §18.
4. **For Part 18B:** the plan's divergence rows *Storage keys* and *Brand strings* (the one-shot cutover).

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–17 are complete, with M1–M5 met.

---

## 3. Part 18A — Production readiness (`klasio`)

1. **Domains:** `app.klasio.com` and `api.klasio.com` serve production through the release flow. `klasio.com` serves marketing. Check the CORS, CSP and cookie settings against the production hosts.
2. **Stripe live mode** (founder: real business details):
   - the app takes live keys only through the environment;
   - the live webhook endpoint is verified;
   - a script or runbook moves pilot accounts from test to live subscriptions. **Never** run it without the founder.
3. **Runbooks**, in this repo's `docs/`:
   - incident response;
   - **backup restore, with a drill performed on staging and its result recorded;**
   - the scaling playbook.
4. **Monitoring:**
   - Sentry alert routing;
   - PostHog dashboards: staff only;
   - Railway and Supabase health alerts;
   - the **external uptime monitor** paging on `GET /v1/health` (runbook C6). **Its public status page stays off** (#36).
5. **Support:**
   - help docs;
   - the published support address (`support@klasio.com`);
   - response targets (#30). There's no in-app ticket system.

---

## 4. Part 18B — Prototype cutover (`tutorSystem`)

The one-shot **`tutoros.*` → `klasio.*`** cutover. Do it once, never piecemeal:
- rename every storage key, with a one-time migration of existing values in the browser;
- rename the brand strings: `students.tutoros.app` → `students.klasio.com`, `status.klasio.io` → `status.klasio.com`, `billing@klasio.io` / `support@klasio.io` → `billing@send.klasio.com` / `support@klasio.com`;
- smoke-test it headlessly, as in the prototype's test harness, with zero console errors;
- update the two divergence rows to closed.

---

## 5. Part 18C — Verification (`klasio`)

Run the full release workflow from a `main` commit to production. Confirm:
- monitoring fires on a deliberate staging fault;
- the uptime monitor pages;
- the support address receives mail.

---

## 6. Out of scope

- New features.
- A public status page.
- Changing data residency.

---

## 7. Definition of done

**The plan's M6 exit:**
- Public launch.
- Paying customers.
- Monitoring alerting correctly.
- The support channel live.

**Plus** `docs/PHASE-18-INVENTORY.md`, with the evidence for each part and the founder checklist marked done or not.

---

## 8. Report

Follow CLAUDE.md §3.9, for each part and each repo touched. The Decisions block covers the restore drill's figures, the alert thresholds, and the pilot-account Stripe migration plan.
