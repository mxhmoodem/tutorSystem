# Phase 13 — Stripe billing ⟶ Milestone M2

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 13), the data-layer reference v5 and the setup runbook, all in `../tutorSystem/docs/`.

**Type:** vertical slice, **Milestone M2 (billing live).** This is All Aces billing its own accounts. It's unrelated to centres invoicing families (Phase 7).
- **The catalogue says what a plan *is*; Stripe says what a customer *pays*.** Their agreement is derived per plan, and only a plan in sync is sold (#37).
- **Nothing compares a plan code** (#25).
- **No card is ever collected.** The account owner manages cards in Stripe's Customer Portal (#44).

**It runs in two parts: 13A database, Stripe and endpoints; 13B web.** Stop and report at the end of 13A.

---

## 1. Read first

1. **`CLAUDE.md`**: §4 (money resolved server-side), §10 (webhooks verify raw bodies; idempotency keys; row locks on limits), §15 (Stripe secrets).
2. **The plan:**
   - **Phase 13**, including its M2 exit criteria;
   - decisions #10, #24, #25, #32, #37 (the pricing source of truth), #44 (payment method);
   - these divergence rows: *Plan capabilities*, *Seats*, *Seat add-ons* (only storage has an add-on), *Card on file*.
3. **The reference:**
   - Part I §11: `plans` (the Stripe columns, `limits` with pooled staff `seats` and `max_students`, `capabilities`, `marketing_bullets`), `subscriptions` (`billing_cycle`, Stripe ids, the pause fields, `redeemed_code_id`, `card_*`), `plan_codes`, `plan_code_redemptions`, `storage_addons`, `billing_events`, `trial_offers`, and the note *Catalogue vs Stripe*;
   - Part II: `plan_capability()`, `plan_limit()`, and the matrix rows;
   - Part III: *Billing (the platform's own)*, `manage_plan_code`, `redeem_plan_code`, `update_trial_offer`.
4. **The runbook:** C1 (Stripe products and prices from the console, the Customer Portal, webhook endpoints and the **full event list**, where price ids are stored) and D4 (`STRIPE_*`).
5. **Behavioural spec** (`../tutorSystem/`):
   - `Plans.jsx` (Pricing page, trials, codes);
   - `Settings.jsx` (the Billing tab);
   - `Centres.jsx` (plan-gated add-centre);
   - `mocks/plans.mock.jsx`;
   - `INVENTORY.md` §4 *Centres & Subscription / Plans & Billing*.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–12c are complete:
- `plans` has had its full column set since Phase 1, and `subscriptions`, `trial_offers` and `processed_events` exist;
- the minimal superadmin route from Phase 5 is there;
- the founder has a Stripe account in test mode, with `STRIPE_*` set per runbook D4.

---

## 3. Scope

### 3.1 Tables (4 new, 2 extended)

**New:** `plan_codes`, `plan_code_redemptions`, `storage_addons`, `billing_events` (append-only).

**Extended:**
- `plans`: adds `stripe_price_id_monthly` / `stripe_price_id_yearly` and `stripe_amount_monthly` / `stripe_amount_yearly`;
- `subscriptions`: adds `billing_cycle`, the Stripe ids, `paused_from` / `paused_until`, `redeemed_code_id`, and `card_brand` / `card_last4` / `card_exp_month` / `card_exp_year`.

### 3.2 RPCs (3) and helpers

| RPC | Notes |
|---|---|
| `manage_plan_code` | Audited |
| `redeem_plan_code` | Audited. Enforces `max_redemptions` and duration expiry; logs the redemption, with a row lock |
| `update_trial_offer` | Audited |

`plan_capability()` and `plan_limit()` now read the full catalogue, including storage add-ons.

### 3.3 Endpoints (5) and one change

| Endpoint | Notes |
|---|---|
| `POST /v1/admin/plans/:id/stripe-prices` | Superadmin, audited. **The only way a price reaches Stripe.** Records the ids and `stripe_amount_*` |
| `POST /v1/billing/checkout` | Plan plus cycle. Audience-matched, synced plans only. Takes an idempotency key |
| `POST /v1/billing/portal` | The Customer Portal, for plan changes, cancellation, invoices and the payment method |
| `POST /v1/billing/pause` | The seasonal pause |
| `POST /v1/webhooks/stripe` | Verifies the signature on the raw body and checks the timestamp. Idempotent through `processed_events`. Syncs `subscriptions`, including the card mirror, and appends `billing_events`. Handles **every event in runbook C1** |

**Change to `GET /v1/plans`:** it now returns only plans in sync with Stripe.

### 3.4 Email

Three templates: subscription payment failed; trial ending; card expiring, sent the calendar month before `card_exp_*`.

### 3.5 Screens

From plan Phase 13 "UI":

**Account owner:**
- **the plan picker:** monthly or yearly, synced plans only;
- **plan cards** listing every capability, with the missing ones **greyed, not hidden**;
- promo-code redemption and billing details in the Billing tab;
- **the payment-method card:** read-only brand · last 4 · expiry, an expiry warning, and "Manage payment method" → the portal. **No card field anywhere** (#44);
- **capability-gated surfaces** with upgrade prompts;
- **the Centres page:** add-centre is plan-gated (`plan_limit(max_centres)`). It is never a new subscription.

**Superadmin:**
- **the Pricing page** (#37):
  - centre and solo plans side by side: prices, limits, capability toggles, pricing bullets;
  - the **Stripe sync state** per plan, with "Create Stripe price";
  - each audience's free trial;
  - the plan-code manager.

---

## 4. Sequencing notes

- **The Pricing page** goes on the minimal superadmin route from Phase 5. Phase 14 places it in the full console.
- **Live mode with real business details** (an M2 exit criterion) is a founder action (runbook C1). Build and test in test mode, and report readiness.
- **The storage add-on** is one 100 GB block at £5/month, created by hand in Stripe (runbook C1).

---

## 5. Out of scope

- The rest of the owner console and `set_account_plan` (Phase 14).
- Solo shells and solo seeds (Phase 13b).
- Seat add-ons: seats change only by changing plan.
- Any card collection, ever.

---

## 6. Part 13A — Database, Stripe and endpoints

**Work order:**
1. migrations: new tables with RLS, then the `ALTER`s;
2. RPCs;
3. the helper updates;
4. typegen;
5. seeds: the centre catalogue (`starter`, `growth`, `scale`) with test-mode price ids, a code of each kind, a paused subscription, a card mirror near expiry;
6. endpoints;
7. the webhook;
8. tests.

**pgTAP:**
- isolation for the new tables;
- `billing_events` is append-only;
- the superadmin-only writes on the catalogue;
- every audited RPC asserts its row.

**Vitest:**
- **webhook idempotency:** a replay produces no duplicate rows;
- **plan limits and capabilities are enforced:** seats, storage, centres, students, invoices per month;
- **no code path compares a plan code:** check with a grep in the test or lint;
- a trial stamped at signup is unaffected by later changes to the offer;
- **code redemption** for each kind (`free_trial`, `percent_off`, `fixed_price`): `max_redemptions` enforced, duration expiry;
- a storage add-on raises the effective quota;
- pause and resume;
- **a plan whose Stripe price is missing or out of date is absent from `GET /v1/plans` and refused by checkout;**
- creating a new price leaves existing subscriptions on their old one.

**Checkpoint 13A:** reset, pgTAP and Vitest green. Report, then stop.

---

## 7. Part 13B — Web

- **Screens** (§3.5), with containers and views.
- **Playwright,** with Stripe in test mode and webhooks forwarded by `stripe listen` locally:
  - an owner subscribes through Checkout;
  - redeems a code;
  - sees the card mirror;
  - meets a capability gate.

---

## 8. Definition of done

**The plan's M2 exit:**
- An account owner can subscribe through Stripe Checkout.
- Plan limits and capabilities are enforced: seats, storage, centres, students, invoices.
- Stripe is in live mode with real business details (founder).
- There's a full audit trail from Phase 1 covering every audited RPC.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- reset and pgTAP green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-13-INVENTORY.md` written.

---

## 9. Report (at each checkpoint)

Follow CLAUDE.md §3.9. The Decisions block covers:
- how sync state is derived;
- proration;
- the pause semantics against Stripe;
- the founder actions still open (live mode).
