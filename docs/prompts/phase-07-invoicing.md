# Phase 7 — Invoicing

> **Build prompt for Claude Code.** Run it from the root of the `klasio` monorepo. Generated 11 December 2026 from the development plan (Phase 7) and the data-layer reference v5, both in `../tutorSystem/docs/`.

**Type:** vertical slice. Invoicing is a **ledger** of money a centre's families owe; no funds move through the platform.
- Invoices bill a **family**, so siblings share one invoice, with per-pupil lines.
- Status is **derived** from schedules versus payments, never stored.
- Issued totals are snapshots.
- **Invoices are admin-only.** Teachers and pupils never read them.

---

## 1. Read first

1. **`CLAUDE.md`**: §4 (ledger-only money), §9, §10 (idempotency keys, rounding, negative amounts, CSV injection), §14 (files), §19.
2. **The plan:**
   - **Phase 7**, including its note *No guardian-facing screen*;
   - decisions #13 (no parent role), #18 (family billing), #25 (`plan_limit`), #33 (typed `centre_invoice_settings`);
   - these divergence rows: *Families*, *Invoice shape*, *Invoice defaults*, *Payment method* (`card_external`), *Ledger freshness*.
3. **The reference:**
   - Part I §8 Invoicing: every table, including `invoices.pdf_file_id` and the notes on status, `no_billing_email`, reminders and reversals;
   - the billing contact on `student_guardians` and `families`;
   - Part II: the *Invoicing (Phase 7)* views, and the matrix rows (admin and owner only);
   - Part III: *Invoicing* endpoints, and the RPC rows named in §3.2.
4. **Behavioural spec** (`../tutorSystem/`): `Invoices.jsx`, `mocks/invoices.mock.jsx`, `INVENTORY.md` §4 *Invoicing*. The prototype has no invoice lines and other known divergences. Follow the reference.

Where this prompt disagrees with those documents, they win: stop and say so.

---

## 2. Starting state

Confirm in Step 0 that Phases 0–6 are complete:
- families and billing guardians exist;
- sessions record `delivered_by` and `delivered_minutes`;
- `classes.hourly_rate` exists;
- the outbox and the files pipeline work.

---

## 3. Scope

### 3.1 Tables (8)

| Table | Notes |
|---|---|
| `centre_invoice_settings` | Currency, VAT registration, tax mode (`none` / `exclusive` / `inclusive`), tax label and rate, due days, auto-send, overdue reminders, reminder cooldown |
| `fee_plans` | |
| `invoice_sequences` | One per centre. Seeded by `provision_account` / `create_centre` from now on; this migration backfills existing centres. **RPC-only:** no interactive role reads or writes it |
| `invoices` | Drafts have `issued_at` null. Per-invoice tax override; totals snapshotted at issue; `pdf_file_id` |
| `invoice_lines` | Per-pupil and per-class attribution, `vat_rate`, `vat_amount` |
| `payment_schedules` | |
| `payments` | Append-only receipts. Reversed, never deleted |
| `invoice_reminders` | |

Extend `provision_account` / `create_centre` to create `centre_invoice_settings` too.

### 3.2 RPCs (6)

| RPC | Notes |
|---|---|
| `generate_invoices` | One draft per family, from delivered sessions × `classes.hourly_rate`, for families not already invoiced for the period |
| `issue_invoice` | Audited. Allocates the number with a row lock, snapshots totals, enforces `plan_limit(max_invoices_per_month)`, auto-sends when configured |
| `send_invoice_reminder` | Checks the cooldown |
| `record_payment` | Audited. Rejects zero or negative amounts |
| `reverse_payment` | Audited. Requires a reason; stamps `reversed_at` / `reversed_by` / `reversal_reason` |
| `void_invoice` | Audited. Its number is never reused |

### 3.3 Views (3)

`v_invoice_status`, `v_outstanding_balance` (with `last_payment_recorded_at`), `v_payment_schedule`.

### 3.4 Endpoints (4)

| Endpoint | Notes |
|---|---|
| `POST /v1/invoices/:id/pdf` | Renders the PDF, stores it through the files pipeline (category `invoices`, archive retention) and sets `pdf_file_id` |
| `POST /v1/invoices/:id/send` | Emails the billing guardian through the outbox with the PDF attached. Fails loudly with `no_billing_email`; refuses within the cooldown; writes `invoice_reminders`; takes an idempotency key |
| `GET /v1/invoices/export` | CSV, escaped against formula injection |
| `POST /v1/invoices/import` | The reconciliation import: references existing numbers only, never generates them |

### 3.5 Email and scheduled jobs

- **Templates:** invoice issued, payment reminder, overdue notice, payment received. Sent from `billing@send.klasio.com` (runbook C2).
- **pg_cron:** reminders N days before an instalment, and an overdue sweep. Both respect the cooldown.

### 3.6 Screens

From plan Phase 7 "UI":
- the **invoice ledger**, with the ledger-freshness line. It warns after 14 days that the outstanding total may include money already received;
- the **invoice detail drawer:** family header, per-sibling lines, mark paid, audit;
- payment entry, including reversal;
- reminders, CSV reconciliation, invoice analytics;
- **invoicing settings** (Settings → Centre);
- the student profile's **Fees** tab, from `v_invoice_status`.

**Dashboard cards:** outstanding and overdue, and the revenue trend. Both come from `v_invoice_status`.

**Never build a guardian-facing screen.** The emailed PDF is the guardian's artefact.

---

## 4. Sequencing notes

- **The revenue-trend card and invoice analytics draw charts.** If the plan's charts ruling is still open, stop before any chart and ask.
- **Import runs synchronously here.** Phase 15 moves large imports onto the `jobs` table (the `invoice_import` kind). Cap the file size, and record the cap in Decisions.
- **The Financial Overview in Analytics** (Phase 12) reads `v_invoice_report`. There's never a second financial list.

---

## 5. Out of scope

The platform's own billing and Stripe (Phase 13), analytics exports (Phase 12), background import jobs (Phase 15), and any guardian login or portal (never).

---

## 6. Work order and tests

**Work order:**
1. migrations with RLS;
2. the settings and sequence extension, with backfill;
3. RPCs;
4. views;
5. typegen;
6. seeds: a family of three siblings, a partly paid, an overdue, a voided and a draft invoice, a reversed payment, and a guardian with no billing email;
7. endpoints;
8. scheduled jobs;
9. tests;
10. UI.

**pgTAP:**
- isolation for all eight tables;
- **teachers and pupils read no invoice data at all;**
- `invoice_sequences` is unreachable directly;
- `payments` can't be updated or deleted, only reversed;
- every audited RPC writes its row.

**Vitest:**
- status derivation for every schedule-and-payment combination;
- tax in each mode, including a per-invoice rate override;
- a family invoice covers several siblings' lines;
- the generated invoice matches the delivered minutes;
- a reminder inside the cooldown is refused;
- send is refused with no billing email;
- zero and negative amounts are refused, with rounding fixed explicitly;
- export → import round-trips, with formula injection escaped;
- concurrent issues never reuse a number.

**Playwright:** an admin creates one invoice for three siblings, records a part payment, sends it, and sees the derived status.

---

## 7. Definition of done

**The plan's exit:**
- An admin creates one invoice for a family of three siblings.
- Status derives correctly from schedule versus payments.
- Tax computes correctly in each mode.
- The PDF emails to the family's billing guardian.
- A second reminder inside the cooldown is refused.
- CSV export and import round-trip.

**Plus the plan's Definition of done:**
- lint, typecheck and test green;
- `supabase db reset` clean, and `supabase test db` green;
- audit assertions;
- no mocks in `apps/web` (stories excepted);
- the preview deploy works;
- seeds updated;
- `docs/PHASE-7-INVENTORY.md` written.

---

## 8. Report

Follow CLAUDE.md §3.9. The Decisions block covers:
- the rounding direction;
- the PDF layout source;
- the import size cap;
- the charts ruling, if it was still open.
